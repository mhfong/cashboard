import { useEffect, useRef, useState } from "react"
import { ArrowUpDown, Check } from "lucide-react"
import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { AlignedReminderBanner } from "@/components/os/AlignedReminderBanner.tsx"
import { BillingCardItem } from "@/components/os/BillingCardItem.tsx"
import { CashPoolsSection } from "@/components/os/CashPoolsSection.tsx"
import { CreditTimeline } from "@/components/os/CreditTimeline.tsx"
import { applyCashPoolDeltas, getCashPoolBalance } from "@/os/cash-pools.ts"
import { formatHkdInt } from "@/os/format.ts"
import {
  borrowDescriptionForCard,
  clampDayOfMonth,
  dayOfMonthFromIso,
  evaluateCardBorrow,
  getCardPostSpent,
  getCardStatementDue,
  nextTxId,
  reconcilePaidCardCycles,
  resolveCardCycleDates,
  swapCreditCardPositions,
} from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import { newRecordId } from "@/os/supabase.ts"
import { useOs } from "@/os/store.tsx"
import type { CreditCard } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"
import { useBackdropClose } from "@/lib/use-backdrop-close.ts"

export function BillingPage() {
  const os = useOs()
  const savingBalance = getCashPoolBalance(os.cashAccounts, "saving")
  const cardBackdrop = useBackdropClose(() => os.setCardModal(null))
  const [reordering, setReordering] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => () => dragCleanupRef.current?.(), [])

  function swapCards(fromId: string, toId: string) {
    if (!os.ensureEditable()) return
    if (fromId === toId) return
    os.setCreditCards((prev) => swapCreditCardPositions(prev, fromId, toId))
  }

  function startPointerDrag(sourceId: string, startX: number, startY: number, immediate = false) {
    dragCleanupRef.current?.()
    let started = immediate
    let latestOverId: string | null = null

    if (started) setDragId(sourceId)

    const onMove = (event: PointerEvent) => {
      if (!started) {
        if (Math.hypot(event.clientX - startX, event.clientY - startY) < 6) return
        started = true
        setDragId(sourceId)
      }
      const targetEl = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-card-id]")
      const targetId = targetEl?.dataset.cardId ?? null
      const nextOver = targetId && targetId !== sourceId ? targetId : null
      if (nextOver !== latestOverId) {
        latestOverId = nextOver
        setOverId(nextOver)
      }
    }

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onEnd)
      window.removeEventListener("pointercancel", onEnd)
      dragCleanupRef.current = null
    }

    const onEnd = (event: PointerEvent) => {
      cleanup()
      if (started && event.type === "pointerup" && latestOverId && latestOverId !== sourceId) {
        swapCards(sourceId, latestOverId)
      }
      setDragId(null)
      setOverId(null)
    }

    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onEnd)
    window.addEventListener("pointercancel", onEnd)
    dragCleanupRef.current = cleanup
  }

  function payCard(card: CreditCard) {
    if (!os.ensureEditable()) return
    const due = getCardStatementDue(card)
    if (due <= 0 || savingBalance < due) return
    const prevCard = card
    const cutDate = card.statementDate.trim()
    const cardKey = canonicalPaymentMethod(card.name).toLowerCase()
    const settledIds = new Set<string>()
    for (const tx of os.transactions) {
      if (String(tx.status ?? "").trim().toLowerCase() !== "pending") continue
      const sameCard =
        (card.accountId && tx.accountId && tx.accountId === card.accountId) ||
        canonicalPaymentMethod(tx.source).toLowerCase() === cardKey
      if (!sameCard) continue
      if (cutDate && tx.date > cutDate) continue
      settledIds.add(tx.id)
    }
    const statementDay = clampDayOfMonth(card.statementDay ?? dayOfMonthFromIso(card.statementDate, 1), 1)
    const dueDay = clampDayOfMonth(card.dueDay ?? dayOfMonthFromIso(card.dueDate, 15), 15)
    const { statementDate, dueDate } = resolveCardCycleDates(statementDay, dueDay, true, os.todayISO)
    const nextStmtBalance = getCardPostSpent(card)
    const nextCard: CreditCard = {
      ...card,
      statementBalance: nextStmtBalance,
      postStatementSpent: 0,
      unpaidBalance: nextStmtBalance,
      paidThisCycle: true,
      statementDay,
      dueDay,
      statementDate,
      dueDate,
      lastPaidDate: os.todayISO,
      lastPaidAmount: due,
    }
    const writes = [
      os.setCreditCards((prev) => prev.map((c) => (c.id === card.id ? nextCard : c))),
      os.setCashAccounts((prev) => applyCashPoolDeltas(prev, { saving: -due })),
      ...(settledIds.size > 0
        ? [
            os.setTransactions(
              (prev) => prev.map((tx) => (settledIds.has(tx.id) ? { ...tx, status: "Paid" } : tx)),
              { adjustBalances: false }
            ),
          ]
        : []),
    ]
    os.afterPersist(writes, () => {
      os.recordAction("Statement Paid", `${card.name} (${formatHkdInt(due)}) settled`, "badge-green", {
        type: "card-pay",
        prevCard,
        nextCard,
        due,
        settledTxIds: [...settledIds],
      })
    })
  }

  function borrowCard(card: CreditCard) {
    if (!os.ensureEditable()) return
    const check = evaluateCardBorrow(card, os.transactions, os.todayISO)
    if (!check.canBorrow) return
    const maxBorrow = check.maxBorrow
    const prevCard = card
    const txId = nextTxId(os.transactions)
    const cut = card.statementDate.trim()
    const beforeCut = Boolean(cut && os.todayISO <= cut)
    const stmt = getCardStatementDue(card) + (beforeCut ? maxBorrow : 0)
    const post = getCardPostSpent(card) + (beforeCut ? 0 : maxBorrow)
    const nextCard: CreditCard = {
      ...card,
      borrowedThisCycle: true,
      statementBalance: stmt,
      postStatementSpent: post,
      unpaidBalance: stmt + post,
    }
    const borrowTx = {
      id: txId,
      date: os.todayISO,
      description: borrowDescriptionForCard(card.name),
      category: "Loan",
      status: "Pending",
      amount: -maxBorrow,
      source: canonicalPaymentMethod(card.name),
      createdAt: new Date().toISOString(),
      excludeFromChart: true,
    }
    const writes = [
      os.setCreditCards((prev) => prev.map((c) => (c.id === card.id ? nextCard : c))),
      os.setCashAccounts((prev) => applyCashPoolDeltas(prev, { saving: maxBorrow })),
      os.setBorrowLoanBalance((v) => v + maxBorrow),
      os.setTransactions((prev) => [borrowTx, ...prev], { adjustBalances: false }),
    ]
    os.afterPersist(writes, () => {
      os.recordAction(
        "Borrow Completed",
        `Borrowed ${formatHkdInt(maxBorrow)} from ${card.name} (1/1 used this month)`,
        "badge-purple",
        {
          type: "card-borrow",
          prevCard,
          nextCard,
          maxBorrow,
          tx: borrowTx,
        }
      )
    })
  }

  function saveCard() {
    const d = os.cardModal
    if (!d || !os.ensureEditable()) return
    if (d.id) {
      const name = d.name.trim()
      if (!name) return
      const pending = os.setCreditCards((prev) =>
        prev.map((c) => {
          if (c.id !== d.id) return c
          const statementDay = clampDayOfMonth(Number(d.statementDay), c.statementDay ?? dayOfMonthFromIso(c.statementDate, 1))
          const dueDay = clampDayOfMonth(Number(d.dueDay), c.dueDay ?? dayOfMonthFromIso(c.dueDate, 15))
          const { statementDate, dueDate } = resolveCardCycleDates(statementDay, dueDay, c.paidThisCycle, os.todayISO)
          const updated: CreditCard = {
            ...c,
            name,
            creditLimit: Math.max(500, Number(d.creditLimit) || c.creditLimit),
            maxBorrowCredit: Math.max(0, Number(d.maxBorrowCredit) || 0),
            statementBalance: Math.max(0, Number(d.statementBalance) || 0),
            postStatementSpent: Math.max(0, Number(d.postStatementSpent) || 0),
            unpaidBalance: (Number(d.statementBalance) || 0) + (Number(d.postStatementSpent) || 0),
            statementDay,
            dueDay,
            statementDate,
            dueDate,
          }
          const editedAmounts =
            Math.abs(updated.statementBalance - getCardStatementDue(c)) > 0.01 ||
            Math.abs(updated.postStatementSpent - getCardPostSpent(c)) > 0.01
          if (statementDate !== c.statementDate && !editedAmounts) {
            return reconcilePaidCardCycles([updated], os.todayISO, { transactions: os.transactions }).cards[0] ?? updated
          }
          return updated
        })
      )
      os.afterPersist(pending, () => {
        os.toast("Card Updated", `${name} schedule synced across Timeline & Calendar`, "badge-blue")
        os.setCardModal(null)
      })
      return
    }
    const cardId = newRecordId()
    const accountId = newRecordId()
    const statementDay = clampDayOfMonth(Number(d.statementDay), 25)
    const dueDay = clampDayOfMonth(Number(d.dueDay), 10)
    const { statementDate, dueDate } = resolveCardCycleDates(statementDay, dueDay, false, os.todayISO)
    const pending = os.setCreditCards((prev) => [
      ...prev,
      {
        id: cardId,
        accountId,
        name: d.name || "New Card",
        creditLimit: Number(d.creditLimit) || 80000,
        maxBorrowCredit: Number(d.maxBorrowCredit) || 0,
        statementBalance: Number(d.statementBalance) || 0,
        postStatementSpent: Number(d.postStatementSpent) || 0,
        unpaidBalance: (Number(d.statementBalance) || 0) + (Number(d.postStatementSpent) || 0),
        statementDay,
        dueDay,
        statementDate,
        dueDate,
        paidThisCycle: false,
        borrowScheduled: false,
        borrowedThisCycle: false,
        sortOrder: prev.reduce((max, c, idx) => Math.max(max, c.sortOrder ?? idx), -1) + 1,
      },
    ])
    os.afterPersist(pending, () => {
      os.toast("Card Added", d.name || "New Card", "badge-green")
      os.setCardModal(null)
    })
  }

  function openEdit(card: CreditCard) {
    os.setCardModal({
      id: card.id,
      name: card.name,
      creditLimit: String(card.creditLimit),
      maxBorrowCredit: String(card.maxBorrowCredit),
      statementBalance: String(getCardStatementDue(card)),
      postStatementSpent: String(getCardPostSpent(card)),
      statementDay: String(card.statementDay ?? dayOfMonthFromIso(card.statementDate, 1)),
      dueDay: String(card.dueDay ?? dayOfMonthFromIso(card.dueDate, 15)),
    })
  }

  const canReorder = os.creditCards.length > 1
  const isReordering = reordering && canReorder

  return (
    <main className="mx-auto w-full max-w-[1540px] flex-1 space-y-5 p-4 pb-24 sm:p-6 lg:pb-6">
      <PageTitle />
      <AlignedReminderBanner variant="billing" animationDelay="0.02s" />

      <CashPoolsSection />

      <section className="init-reveal saas-card card-tone-amber space-y-4 p-5" style={{ animationDelay: "0.08s" }}>
        <div className="flex items-start justify-between gap-3 border-b border-subtle pb-3.5 sm:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-ink">Credit Cards</h2>
              <span className="rounded badge-cyan px-2 py-0.5 font-mono text-[10px]">{os.creditCards.length} Active</span>
            </div>
            <p className="mt-0.5 text-xs text-ink-subtle">
              {isReordering
                ? "Drag a card onto another or use arrows to interchange positions · syncs to Timeline"
                : "Statement & Due Date edits sync across Timeline & Calendar"}
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {canReorder ? (
              <button
                type="button"
                aria-pressed={isReordering}
                title={isReordering ? "Finish reordering credit cards" : "Interchange credit card positions"}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:px-3",
                  isReordering
                    ? "border-accent-orange/60 bg-accent-orange/15 text-accent-orange hover:bg-accent-orange/25"
                    : "border-subtle bg-canvas text-ink-secondary hover:border-strong hover:text-ink"
                )}
                onClick={() => {
                  setReordering((v) => !v)
                  setDragId(null)
                  setOverId(null)
                }}
              >
                {isReordering ? <Check className="h-3.5 w-3.5" /> : <ArrowUpDown className="h-3.5 w-3.5" />}
                <span>{isReordering ? "Done" : "Reorder"}</span>
              </button>
            ) : null}
            <button
              type="button"
              className="btn-premium-cta inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap sm:px-3.5"
              onClick={() => os.setCardModal({ id: null, name: "", creditLimit: "80000", maxBorrowCredit: "12000", statementBalance: "0", postStatementSpent: "0", statementDay: "25", dueDay: "10" })}
            >
              <span>+</span>
              <span className="sm:hidden">Add Card</span>
              <span className="hidden sm:inline">Add New Card</span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          {os.creditCards.map((card, index) => (
            <BillingCardItem
              key={card.id}
              card={card}
              availableCash={savingBalance}
              borrowCheck={evaluateCardBorrow(card, os.transactions, os.todayISO)}
              transactions={os.transactions}
              onEdit={() => openEdit(card)}
              onBorrow={() => borrowCard(card)}
              onPay={() => payCard(card)}
              todayISO={os.todayISO}
              reordering={isReordering}
              isDragging={dragId === card.id}
              isDragOver={overId === card.id}
              canMovePrev={index > 0}
              canMoveNext={index < os.creditCards.length - 1}
              onStartDrag={(clientX, clientY, immediate) => startPointerDrag(card.id, clientX, clientY, immediate)}
              onMovePrev={index > 0 ? () => swapCards(card.id, os.creditCards[index - 1]!.id) : undefined}
              onMoveNext={index < os.creditCards.length - 1 ? () => swapCards(card.id, os.creditCards[index + 1]!.id) : undefined}
            />
          ))}
        </div>
      </section>

      <CreditTimeline />

      {os.cardModal ? (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" {...cardBackdrop}>
          <div className="saas-card max-h-[90vh] w-full max-w-md overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">{os.cardModal.id ? `Edit ${os.cardModal.name || "Card"}` : "Add Credit Card"}</h3>
                <p className="mt-0.5 font-mono text-[11px] text-ink-subtle">
                  {os.cardModal.id ? "Updates sync across Timeline & Calendar" : "Adds card to Billing, Timeline & Financial Calendar"}
                </p>
              </div>
              <button type="button" className="cursor-pointer font-mono text-ink-secondary hover:text-ink" onClick={() => os.setCardModal(null)}>✕</button>
            </div>
            <form className="mt-4 space-y-3 text-xs" onSubmit={(e) => { e.preventDefault(); saveCard() }}>
              <label className="mb-1 block font-medium text-ink-secondary">Card Name<input required placeholder="e.g., Citi Cash Back" value={os.cardModal.name} onChange={(e) => os.setCardModal({ ...os.cardModal!, name: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-xs text-ink placeholder-ink-subtle placeholder:text-xs focus:border-strong focus:outline-none" /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="mb-1 block font-medium text-ink-secondary">Credit Limit (HK$)<input required type="number" step="0.01" min={os.cardModal.id ? 500 : 1000} value={os.cardModal.creditLimit} onChange={(e) => os.setCardModal({ ...os.cardModal!, creditLimit: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-ink focus:border-strong focus:outline-none" /></label>
                <label className="mb-1 block font-medium text-ink-secondary">Max Borrow (HK$)<input required type="number" step="0.01" min="0" value={os.cardModal.maxBorrowCredit} onChange={(e) => os.setCardModal({ ...os.cardModal!, maxBorrowCredit: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-ink focus:border-strong focus:outline-none" /></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="mb-1 block font-medium text-ink-secondary">Statement Due (HK$)<input required type="number" step="0.01" min="0" value={os.cardModal.statementBalance} onChange={(e) => os.setCardModal({ ...os.cardModal!, statementBalance: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-ink focus:border-strong focus:outline-none" /></label>
                <label className="mb-1 block font-medium text-ink-secondary">Post-Cut Spent (HK$)<input required type="number" step="0.01" min="0" value={os.cardModal.postStatementSpent} onChange={(e) => os.setCardModal({ ...os.cardModal!, postStatementSpent: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-ink focus:border-strong focus:outline-none" /></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="mb-1 block font-medium text-ink-secondary">Statement Day (1–31)<input required type="number" min={1} max={31} step={1} value={os.cardModal.statementDay} onChange={(e) => os.setCardModal({ ...os.cardModal!, statementDay: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-ink focus:border-strong focus:outline-none" /></label>
                <label className="mb-1 block font-medium text-ink-secondary">Due Day (1–31)<input required type="number" min={1} max={31} step={1} value={os.cardModal.dueDay} onChange={(e) => os.setCardModal({ ...os.cardModal!, dueDay: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-ink focus:border-strong focus:outline-none" /></label>
              </div>
              <div className="flex justify-end gap-2 border-t border-subtle pt-2">
                <button type="button" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-ink-secondary hover:text-ink" onClick={() => os.setCardModal(null)}>Cancel</button>
                <button type="submit" className="btn-premium-cta cursor-pointer rounded-lg px-3.5 py-1.5 font-semibold">{os.cardModal.id ? "Update Card" : "Add Card"}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  )
}
