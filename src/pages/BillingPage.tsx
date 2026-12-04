import { useEffect, useMemo, useRef, useState } from "react"
import { useLocation } from "react-router"
import { ChevronDown } from "lucide-react"
import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { AlignedReminderBanner } from "@/components/os/AlignedReminderBanner.tsx"
import { DisabledPreviewTooltip } from "@/components/os/DisabledPreviewTooltip.tsx"
import { addDaysIso, addMonthsIso, daysBetweenIso, formatHkdInt, formatSignedHkdDec, parseIsoDate } from "@/os/format.ts"
import {
  TL_COL_EVENT,
  borrowDescriptionForCard,
  canonicalCategory,
  clampDayOfMonth,
  creditTimelineWindow,
  dayOfMonthFromIso,
  dueCountdownLabel,
  evaluateCardBorrow,
  getCardPostSpent,
  getCardStatementDue,
  incomeDatesInWindow,
  nextTxId,
  resolveCardCycleDates,
  timelineColumnLayout,
  timelineCycleForCard,
  type BorrowCheckResult,
} from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import { newRecordId } from "@/os/supabase.ts"
import { useOs } from "@/os/store.tsx"
import type { CreditCard, Transaction } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

const TL_LABEL = 140
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export function BillingPage() {
  const os = useOs()

  function payCard(card: CreditCard) {
    if (!os.ensureEditable()) return
    const due = getCardStatementDue(card)
    if (due <= 0 || os.kpis.totalCash < due) return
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
    const writes = [
      os.setCreditCards((prev) =>
        prev.map((c) => {
          if (c.id !== card.id) return c
          const nextStmtBalance = getCardPostSpent(c)
          return {
            ...c,
            statementBalance: nextStmtBalance,
            postStatementSpent: 0,
            unpaidBalance: nextStmtBalance,
            paidThisCycle: true,
            statementDate: addMonthsIso(c.statementDate, 1),
            dueDate: addMonthsIso(c.dueDate, 1),
            lastPaidDate: os.todayISO,
            lastPaidAmount: due,
          }
        })
      ),
      os.setCashAccounts((prev) =>
        prev.map((account, i) => (i === 0 ? { ...account, balance: account.balance - due } : account))
      ),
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
      os.toast("Statement Paid", `${card.name} (${formatHkdInt(due)}) settled`, "badge-green", () => {
        os.setCreditCards((prev) => prev.map((c) => (c.id === prevCard.id ? prevCard : c)))
        os.setCashAccounts((prev) =>
          prev.map((account, i) => (i === 0 ? { ...account, balance: account.balance + due } : account))
        )
        if (settledIds.size > 0) {
          os.setTransactions(
            (prev) => prev.map((tx) => (settledIds.has(tx.id) ? { ...tx, status: "Pending" } : tx)),
            { adjustBalances: false }
          )
        }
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
    const writes = [
      os.setCreditCards((prev) =>
        prev.map((c) => {
          if (c.id !== card.id) return c
          const cut = c.statementDate.trim()
          const beforeCut = Boolean(cut && os.todayISO <= cut)
          const stmt = getCardStatementDue(c) + (beforeCut ? maxBorrow : 0)
          const post = getCardPostSpent(c) + (beforeCut ? 0 : maxBorrow)
          return {
            ...c,
            borrowedThisCycle: true,
            statementBalance: stmt,
            postStatementSpent: post,
            unpaidBalance: stmt + post,
          }
        })
      ),
      os.setCashAccounts((prev) =>
        prev.map((account, i) => (i === 0 ? { ...account, balance: account.balance + maxBorrow } : account))
      ),
      os.setBorrowLoanBalance((v) => v + maxBorrow),
      os.setTransactions((prev) => [
        {
          id: txId,
          date: os.todayISO,
          description: borrowDescriptionForCard(card.name),
          category: "Loan",
          status: "Pending",
          amount: -maxBorrow,
          source: canonicalPaymentMethod(card.name),
          excludeFromChart: true,
        },
        ...prev,
      ], { adjustBalances: false }),
    ]
    os.afterPersist(writes, () => {
      os.toast(
        "Borrow Completed",
        `Borrowed ${formatHkdInt(maxBorrow)} from ${card.name} (1/1 used this month)`,
        "badge-purple",
        () => {
          os.setCreditCards((prev) => prev.map((c) => (c.id === prevCard.id ? prevCard : c)))
          os.setCashAccounts((prev) =>
            prev.map((account, i) => (i === 0 ? { ...account, balance: account.balance - maxBorrow } : account))
          )
          os.setBorrowLoanBalance((v) => Math.max(0, v - maxBorrow))
          os.setTransactions((prev) => prev.filter((tx) => tx.id !== txId), { adjustBalances: false })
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
          return {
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

  return (
    <main className="mx-auto w-full max-w-[1540px] flex-1 space-y-5 p-4 pb-24 sm:p-6 lg:pb-6">
      <PageTitle />
      {os.stmtNotice ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#76b9f0]/30 bg-[#76b9f0]/10 p-3.5 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="rounded badge-blue px-2 py-0.5 font-mono text-[10px]">Preview Notice</span>
            <span className="text-[#e2e8f0]">Statement preview is read-only in the preview shell. No external bank connection or fund movement is triggered.</span>
          </div>
          <button type="button" className="cursor-pointer px-1.5 font-mono text-[#94a3b8]" onClick={() => os.setStmtNotice(false)}>✕</button>
        </div>
      ) : null}

      <AlignedReminderBanner variant="billing" animationDelay="0.02s" onPay={payCard} />

      <section className="init-reveal saas-card space-y-4 p-5" style={{ animationDelay: "0.05s" }}>
        <div className="flex items-start justify-between gap-3 border-b border-subtle pb-3.5 sm:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-white">Credit Cards</h2>
              <span className="rounded badge-cyan px-2 py-0.5 font-mono text-[10px]">{os.creditCards.length} Active</span>
            </div>
            <p className="mt-0.5 text-xs text-[#64748b]">Statement & Due Date edits sync across Timeline & Calendar</p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              type="button"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent-orange px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-[#13151a] transition-colors hover:bg-[#eda772] sm:px-3.5"
              onClick={() => os.setCardModal({ id: null, name: "", creditLimit: "80000", maxBorrowCredit: "12000", statementBalance: "0", postStatementSpent: "0", statementDay: "25", dueDay: "10" })}
            >
              <span>+</span>
              <span className="sm:hidden">Add Card</span>
              <span className="hidden sm:inline">Add New Card</span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          {os.creditCards.map((card) => (
            <BillingCardItem
              key={card.id}
              card={card}
              availableCash={os.kpis.totalCash}
              borrowCheck={evaluateCardBorrow(card, os.transactions, os.todayISO)}
              transactions={os.transactions}
              onEdit={() => openEdit(card)}
              onBorrow={() => borrowCard(card)}
              onPay={() => payCard(card)}
              todayISO={os.todayISO}
            />
          ))}
        </div>
      </section>

      <TimelineSection />

      {os.cardModal ? (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => os.setCardModal(null)}>
          <div className="saas-card max-h-[90vh] w-full max-w-md overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <div>
                <h3 className="text-sm font-semibold text-white">{os.cardModal.id ? `Edit ${os.cardModal.name || "Card"}` : "Add Credit Card"}</h3>
                <p className="mt-0.5 font-mono text-[11px] text-[#64748b]">
                  {os.cardModal.id ? "Updates sync across Timeline & Calendar" : "Adds card to Billing, Timeline & Financial Calendar"}
                </p>
              </div>
              <button type="button" className="cursor-pointer font-mono text-[#94a3b8] hover:text-white" onClick={() => os.setCardModal(null)}>✕</button>
            </div>
            <form className="mt-4 space-y-3 text-xs" onSubmit={(e) => { e.preventDefault(); saveCard() }}>
              <label className="mb-1 block font-medium text-[#94a3b8]">Card Name<input required placeholder="e.g., Citi Cash Back" value={os.cardModal.name} onChange={(e) => os.setCardModal({ ...os.cardModal!, name: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-white placeholder-[#64748b] focus:border-strong focus:outline-none" /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="mb-1 block font-medium text-[#94a3b8]">Credit Limit (HK$)<input required type="number" step="0.01" min={os.cardModal.id ? 500 : 1000} value={os.cardModal.creditLimit} onChange={(e) => os.setCardModal({ ...os.cardModal!, creditLimit: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
                <label className="mb-1 block font-medium text-[#94a3b8]">Max Borrow (HK$)<input required type="number" step="0.01" min="0" value={os.cardModal.maxBorrowCredit} onChange={(e) => os.setCardModal({ ...os.cardModal!, maxBorrowCredit: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="mb-1 block font-medium text-[#94a3b8]">Statement Due (HK$)<input required type="number" step="0.01" min="0" value={os.cardModal.statementBalance} onChange={(e) => os.setCardModal({ ...os.cardModal!, statementBalance: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
                <label className="mb-1 block font-medium text-[#94a3b8]">Post-Cut Spent (HK$)<input required type="number" step="0.01" min="0" value={os.cardModal.postStatementSpent} onChange={(e) => os.setCardModal({ ...os.cardModal!, postStatementSpent: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="mb-1 block font-medium text-[#94a3b8]">Statement Day (1–31)<input required type="number" min={1} max={31} step={1} value={os.cardModal.statementDay} onChange={(e) => os.setCardModal({ ...os.cardModal!, statementDay: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
                <label className="mb-1 block font-medium text-[#94a3b8]">Due Day (1–31)<input required type="number" min={1} max={31} step={1} value={os.cardModal.dueDay} onChange={(e) => os.setCardModal({ ...os.cardModal!, dueDay: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
              </div>
              <div className="flex justify-end gap-2 border-t border-subtle pt-2">
                <button type="button" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-[#94a3b8] hover:text-white" onClick={() => os.setCardModal(null)}>Cancel</button>
                <button type="submit" className="cursor-pointer rounded-lg bg-accent-orange px-3.5 py-1.5 font-semibold text-[#13151a] hover:bg-[#eda772]">{os.cardModal.id ? "Update Card" : "Add Card"}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  )
}

function cardCycleTransactions(card: CreditCard, transactions: Transaction[]) {
  const cutDate = card.statementDate.trim()
  const cardKey = canonicalPaymentMethod(card.name).toLowerCase()
  const before: Transaction[] = []
  const after: Transaction[] = []
  let beforeNet = 0
  let afterNet = 0
  for (const tx of transactions) {
    if (String(tx.status ?? "").trim().toLowerCase() !== "pending") continue
    const sameCard =
      (card.accountId && tx.accountId && tx.accountId === card.accountId) ||
      canonicalPaymentMethod(tx.source).toLowerCase() === cardKey
    if (!sameCard) continue
    if (!cutDate || tx.date <= cutDate) {
      before.push(tx)
      beforeNet += tx.amount
    } else {
      after.push(tx)
      afterNet += tx.amount
    }
  }
  const byDateDesc = (a: Transaction, b: Transaction) =>
    b.date.localeCompare(a.date) || b.id.localeCompare(a.id)
  before.sort(byDateDesc)
  after.sort(byDateDesc)
  return {
    before,
    after,
    beforeNet: Math.round(beforeNet * 100) / 100,
    afterNet: Math.round(afterNet * 100) / 100,
  }
}

function BillingCardItem({
  card,
  availableCash,
  borrowCheck,
  transactions,
  onEdit,
  onBorrow,
  onPay,
  todayISO,
}: {
  card: CreditCard
  availableCash: number
  borrowCheck: BorrowCheckResult
  transactions: Transaction[]
  onEdit: () => void
  onBorrow: () => void
  onPay: () => void
  todayISO: string
}) {
  const down = useRef({ x: 0, y: 0, hadSelection: false })
  const editTimer = useRef<number | null>(null)
  const [logOpen, setLogOpen] = useState(false)
  const cycleTxs = useMemo(() => cardCycleTransactions(card, transactions), [card, transactions])

  useEffect(() => () => {
    if (editTimer.current) window.clearTimeout(editTimer.current)
  }, [])

  const stmtDue = getCardStatementDue(card)
  const canPay = stmtDue > 0 && availableCash >= stmtDue
  const postSpent = getCardPostSpent(card)
  const totalSpent = stmtDue + postSpent
  const limit = Math.max(1, Number(card.creditLimit) || 1)
  const beforePct = Math.min(100, (stmtDue / limit) * 100)
  const afterPct = Math.min(Math.max(0, 100 - beforePct), (postSpent / limit) * 100)
  const maxBorrow = borrowCheck.maxBorrow
  const canBorrow = borrowCheck.canBorrow
  const daysToDue = daysBetweenIso(todayISO, card.dueDate)
  const isCriticalDue = stmtDue > 0 && daysToDue <= 3
  const isSoonDue = stmtDue > 0 && daysToDue > 3 && daysToDue <= 7
  const dueCountdown = dueCountdownLabel(daysToDue)
  const duePillClass =
    stmtDue <= 0
      ? "badge-green"
      : isCriticalDue
        ? "badge-red shadow-[0_0_10px_rgba(240,113,120,0.28)]"
        : isSoonDue
          ? "badge-amber shadow-[0_0_10px_rgba(236,196,107,0.2)]"
          : "badge-green"
  const borrowLabel = borrowCheck.borrowedThisMonth ? "Borrowed" : maxBorrow > 0 ? "Borrow" : "No Borrow"
  const payDisabledReasons =
    stmtDue <= 0
      ? ["No due this cycle"]
      : [`Short ${formatHkdInt(Math.max(0, stmtDue - availableCash))}`]

  function clearEditTimer() {
    if (editTimer.current) {
      window.clearTimeout(editTimer.current)
      editTimer.current = null
    }
  }

  return (
    <div
      title="Click card to edit details"
      className={cn(
        "billing-card-item cursor-pointer space-y-3.5 rounded-xl border bg-canvas p-4 sm:p-5",
        isCriticalDue ? "border-accent-red/50 threshold-row-crit" : "border-subtle hover:border-accent-orange/60"
      )}
      onPointerDown={(e) => {
        const sel = window.getSelection()
        down.current = {
          x: e.clientX,
          y: e.clientY,
          hadSelection: Boolean(sel && sel.toString().trim().length > 0),
        }
      }}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button")) return
        const moved = Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 4
        const sel = window.getSelection()
        const hasSelection = Boolean(sel && sel.toString().trim().length > 0)
        if (moved || hasSelection || down.current.hadSelection || e.shiftKey || e.detail > 1) {
          clearEditTimer()
          return
        }
        if ((e.target as HTMLElement).closest(".billing-card-text")) {
          clearEditTimer()
          return
        }
        clearEditTimer()
        editTimer.current = window.setTimeout(() => {
          editTimer.current = null
          const currentSel = window.getSelection()
          if (currentSel && currentSel.toString().trim().length > 0) return
          onEdit()
        }, 180)
      }}
    >
      <div className="flex items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="billing-card-text truncate text-[15px] font-semibold tracking-tight text-white">{card.name}</span>
            <button
              type="button"
              title="Edit card details"
              className="billing-card-edit-hint inline-flex shrink-0 cursor-pointer items-center gap-1 font-mono text-[10px] text-accent-orange hover:underline"
              onClick={(e) => { e.stopPropagation(); onEdit() }}
            >
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
              <span>Edit</span>
            </button>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <DisabledPreviewTooltip disabled={!canBorrow} heading="Borrow Locked" reasons={borrowCheck.reasons}>
            <button
              type="button"
              title={canBorrow ? `1-time borrow max limit (${formatHkdInt(maxBorrow)}) this month` : undefined}
              disabled={!canBorrow}
              className={cn("rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold", canBorrow ? "badge-red cursor-pointer hover:opacity-90" : "cursor-not-allowed border border-subtle bg-surface text-[#64748b]")}
              onClick={(e) => { e.stopPropagation(); onBorrow() }}
            >
              {borrowLabel}
            </button>
          </DisabledPreviewTooltip>
          <DisabledPreviewTooltip disabled={!canPay} heading={stmtDue <= 0 ? "Paid" : "Insufficient Cash"} reasons={payDisabledReasons}>
            <button
              type="button"
              title={canPay ? `Pay statement due (${formatHkdInt(stmtDue)})` : undefined}
              disabled={!canPay}
              className={cn("rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold", canPay ? "badge-green cursor-pointer hover:opacity-90" : "cursor-not-allowed border border-subtle bg-surface text-[#64748b]")}
              onClick={(e) => { e.stopPropagation(); onPay() }}
            >
              {stmtDue > 0 ? "Pay Due" : "Paid"}
            </button>
          </DisabledPreviewTooltip>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
          <div className="flex items-center gap-2">
            <span className={cn("billing-card-text inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold", duePillClass)}>
              {stmtDue > 0 ? (
                isCriticalDue ? (
                  <svg className="h-3.5 w-3.5 shrink-0 text-accent-red" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
                ) : (
                  <svg className="h-3 w-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                )
              ) : null}
              <span>{stmtDue > 0 ? dueCountdown : "Settled"}</span>
            </span>
            <span className="billing-card-text text-[11px] text-[#94a3b8]">Due {card.dueDate}</span>
          </div>
          <div className="billing-card-text text-[11px] font-semibold text-white">
            {formatHkdInt(totalSpent)}
            <span className="font-normal text-[#64748b]"> / {formatHkdInt(limit)}</span>
          </div>
        </div>
        <div className={cn("flex h-2 w-full overflow-hidden rounded-full bg-elevated", beforePct > 0 && afterPct > 0 && "gap-0.5")}>
          {beforePct > 0 ? <div title={`Before Statement: ${formatHkdInt(stmtDue)}`} className={cn("h-full transition-all duration-300", isCriticalDue ? "threshold-bar-crit" : "bg-accent-red")} style={{ width: `${beforePct.toFixed(2)}%` }} /> : null}
          {afterPct > 0 ? <div title={`After Statement: ${formatHkdInt(postSpent)}`} className="h-full bg-accent-blue transition-all duration-300" style={{ width: `${afterPct.toFixed(2)}%` }} /> : null}
        </div>
      </div>

      <div className="grid grid-cols-2 divide-x divide-subtle/80 rounded-lg border border-subtle/75 bg-surface/70 font-mono tabular-nums">
        <div className="px-3 py-2">
          <div className={cn("billing-card-text flex items-center gap-1.5 text-[10px]", isCriticalDue ? "font-semibold text-accent-red" : "text-[#94a3b8]")}>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-red" />
            <span className="truncate">Before Statement</span>
          </div>
          <div className={cn("billing-card-text mt-0.5 text-xs font-semibold sm:text-[13px]", isCriticalDue ? "text-accent-red" : "text-white")}>{formatHkdInt(stmtDue)}</div>
        </div>
        <div className="px-3 py-2">
          <div className="billing-card-text flex items-center gap-1.5 text-[10px] text-[#94a3b8]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-blue" />
            <span className="truncate">After · Cut {card.statementDate.slice(5)}</span>
          </div>
          <div className="billing-card-text mt-0.5 text-xs font-semibold text-white sm:text-[13px]">{formatHkdInt(postSpent)}</div>
        </div>
      </div>

      <div className="rounded-lg border border-subtle/75 bg-surface/50" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          aria-expanded={logOpen}
          aria-label={`Toggle ${card.name} transaction log`}
          className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-[11px] text-[#94a3b8] transition-colors hover:text-white"
          onClick={() => setLogOpen((prev) => !prev)}
        >
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <span>Transaction Log</span>
            <span className="font-mono text-[10px] text-[#64748b] tabular-nums">
              {cycleTxs.before.length + cycleTxs.after.length > 0
                ? `${cycleTxs.before.length} before · ${cycleTxs.after.length} after`
                : "No pending entries"}
            </span>
          </span>
          <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 transition-transform duration-150", logOpen && "rotate-180")} />
        </button>
        {logOpen ? (
          <div className="max-h-64 space-y-3 overflow-y-auto border-t border-subtle/75 px-3 py-2.5 text-[11px]">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="flex items-center gap-1.5 font-semibold text-accent-red">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-red" />
                    <span className="truncate">Before Statement (≤ {card.statementDate})</span>
                  </span>
                  <span className="shrink-0 rounded border border-subtle bg-elevated px-1.5 py-0.2 text-[#94a3b8] tabular-nums">
                    {cycleTxs.before.length} {cycleTxs.before.length === 1 ? "tx" : "txs"}
                  </span>
                </div>
                <span className={cn("shrink-0 font-semibold whitespace-nowrap tabular-nums", cycleTxs.beforeNet < 0 ? "text-accent-red" : cycleTxs.beforeNet > 0 ? "text-accent-green" : "text-[#64748b]")}>
                  {cycleTxs.before.length ? formatSignedHkdDec(cycleTxs.beforeNet) : "HK$ 0.00"}
                </span>
              </div>
              {cycleTxs.before.length ? (
                <ul className="divide-y divide-subtle/50 rounded-md border border-subtle/60 bg-canvas/70">
                  {cycleTxs.before.map((tx) => (
                    <li key={tx.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-2.5 py-1.5">
                      <span className="font-mono text-[10px] whitespace-nowrap text-[#64748b] tabular-nums">{tx.date}</span>
                      <span className="truncate text-[#e2e8f0]" title={tx.description}>{tx.description}</span>
                      <span className={cn("font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums", tx.amount < 0 ? "text-accent-red" : "text-accent-green")}>
                        {formatSignedHkdDec(tx.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-mono text-[10px] text-[#64748b]">No pending transactions before statement cut.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="flex items-center gap-1.5 font-semibold text-accent-blue">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-blue" />
                    <span className="truncate">After Statement (&gt; {card.statementDate})</span>
                  </span>
                  <span className="shrink-0 rounded border border-subtle bg-elevated px-1.5 py-0.2 text-[#94a3b8] tabular-nums">
                    {cycleTxs.after.length} {cycleTxs.after.length === 1 ? "tx" : "txs"}
                  </span>
                </div>
                <span className={cn("shrink-0 font-semibold whitespace-nowrap tabular-nums", cycleTxs.afterNet < 0 ? "text-accent-red" : cycleTxs.afterNet > 0 ? "text-accent-green" : "text-[#64748b]")}>
                  {cycleTxs.after.length ? formatSignedHkdDec(cycleTxs.afterNet) : "HK$ 0.00"}
                </span>
              </div>
              {cycleTxs.after.length ? (
                <ul className="divide-y divide-subtle/50 rounded-md border border-subtle/60 bg-canvas/70">
                  {cycleTxs.after.map((tx) => (
                    <li key={tx.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-2.5 py-1.5">
                      <span className="font-mono text-[10px] whitespace-nowrap text-[#64748b] tabular-nums">{tx.date}</span>
                      <span className="truncate text-[#e2e8f0]" title={tx.description}>{tx.description}</span>
                      <span className={cn("font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums", tx.amount < 0 ? "text-accent-red" : "text-accent-green")}>
                        {formatSignedHkdDec(tx.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-mono text-[10px] text-[#64748b]">No pending transactions after statement cut.</p>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function TimelineSection() {
  const os = useOs()
  const location = useLocation()
  const canvasRef = useRef<HTMLDivElement>(null)
  const drag = useRef({ down: false, startX: 0, scroll: 0 })
  const incomeMenuRef = useRef<HTMLDivElement>(null)
  const [incomeMenuOpen, setIncomeMenuOpen] = useState(false)
  const [incomeDayDraft, setIncomeDayDraft] = useState(String(os.incomeDay))
  const incomeDates = useMemo(() => {
    const win = creditTimelineWindow(os.todayISO)
    return incomeDatesInWindow(win.start, win.days, os.incomeDay)
  }, [os.incomeDay, os.todayISO])
  const incomeDateSet = useMemo(() => new Set(incomeDates), [incomeDates])

  useEffect(() => {
    if (!incomeMenuOpen) return
    function onPointerDown(event: MouseEvent) {
      if (incomeMenuRef.current && !incomeMenuRef.current.contains(event.target as Node)) {
        setIncomeMenuOpen(false)
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setIncomeMenuOpen(false)
    }
    document.addEventListener("mousedown", onPointerDown)
    window.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      window.removeEventListener("keydown", onKey)
    }
  }, [incomeMenuOpen])
  const lanes = useMemo(() => {
    return os.creditCards.map((c) => {
      const cycle = timelineCycleForCard(c, os.todayISO)
      const events: { key: string; date: string; label: string; amtStr: string; fullTitle: string; badge: string }[] = []
      const dueAmt = getCardStatementDue(c)
      if (dueAmt > 0) {
        events.push({
          key: `due-${cycle.dueDate}`,
          date: cycle.dueDate,
          label: "Due",
          amtStr: `$${Math.round(dueAmt).toLocaleString("en-US")}`,
          fullTitle: `${c.name} Payment Due · ${formatHkdInt(dueAmt)} (${cycle.dueDate})`,
          badge: "badge-red",
        })
      }
      const nextDueAmt = getCardPostSpent(c)
      const nextDueDate = cycle.dueDate ? addMonthsIso(cycle.dueDate, 1) : ""
      if (nextDueAmt > 0 && nextDueDate) {
        events.push({
          key: `next-due-${nextDueDate}`,
          date: nextDueDate,
          label: "Next Due",
          amtStr: `$${Math.round(nextDueAmt).toLocaleString("en-US")}`,
          fullTitle: `${c.name} Next Statement Due · ${formatHkdInt(nextDueAmt)} (${nextDueDate})`,
          badge: "badge-blue",
        })
      }
      const cardKey = canonicalPaymentMethod(c.name).toLowerCase()
      let paidDate = c.lastPaidDate ?? null
      let paidAmt = Math.max(0, Number(c.lastPaidAmount) || 0)
      if ((!paidDate || paidAmt <= 0) && c.paidThisCycle) {
        const prevCut = addMonthsIso(cycle.statementDate, -1)
        const prevPrevCut = addMonthsIso(prevCut, -1)
        const prevDue = addMonthsIso(cycle.dueDate, -1)
        let sum = 0
        for (const tx of os.transactions) {
          if (tx.amount >= 0) continue
          if (String(tx.status ?? "").trim().toLowerCase() !== "paid") continue
          const sameCard =
            (c.accountId && tx.accountId && tx.accountId === c.accountId) ||
            canonicalPaymentMethod(tx.source).toLowerCase() === cardKey
          if (!sameCard) continue
          if (tx.date > prevPrevCut && tx.date <= prevCut) {
            sum += Math.abs(Number(tx.amount) || 0)
          }
        }
        if (sum > 0) {
          paidDate = prevDue
          paidAmt = sum
        }
      }
      if (paidDate && paidAmt > 0) {
        events.push({
          key: `paid-${paidDate}`,
          date: paidDate,
          label: "Paid",
          amtStr: `$${Math.round(paidAmt).toLocaleString("en-US")}`,
          fullTitle: `${c.name} Statement Paid · ${formatHkdInt(paidAmt)} (${paidDate})`,
          badge: "badge-green",
        })
      }
      for (const tx of os.transactions) {
        if (canonicalCategory(tx.category).toLowerCase() !== "loan") continue
        const amt = Math.abs(Number(tx.amount) || 0)
        if (amt <= 0) continue
        const sameCard =
          (c.accountId && tx.accountId && tx.accountId === c.accountId) ||
          canonicalPaymentMethod(tx.source).toLowerCase() === cardKey
        if (!sameCard) continue
        const isPending = String(tx.status ?? "").trim().toLowerCase() === "pending"
        events.push({
          key: `borrow-${tx.id}`,
          date: tx.date,
          label: "Borrow",
          amtStr: `$${Math.round(amt).toLocaleString("en-US")}`,
          fullTitle: `${tx.description || `${c.name} Borrow`} · ${formatHkdInt(amt)} (${tx.date})`,
          badge: isPending ? "badge-purple" : "badge-green",
        })
      }
      return {
        name: c.name,
        sub: `Cut ${cycle.statementDate.slice(5)}`,
        statementDate: cycle.statementDate,
        nextStatementDate: cycle.statementDate ? addMonthsIso(cycle.statementDate, 1) : "",
        events,
      }
    })
  }, [os.creditCards, os.transactions, os.todayISO])
  const layout = useMemo(() => {
    const eventDates = [
      ...incomeDates,
      ...lanes.flatMap((lane) => lane.events.map((event) => event.date)),
    ]
    const maxEventsPerDate = new Map<string, number>()
    for (const lane of lanes) {
      const laneCounts = new Map<string, number>()
      for (const ev of lane.events) {
        const next = (laneCounts.get(ev.date) ?? 0) + 1
        laneCounts.set(ev.date, next)
        if (next > (maxEventsPerDate.get(ev.date) ?? 0)) {
          maxEventsPerDate.set(ev.date, next)
        }
      }
    }
    return timelineColumnLayout(os.todayISO, eventDates, maxEventsPerDate)
  }, [incomeDates, lanes, os.todayISO])
  const { start: tlStart, days: tlDays, widths: colWidths, offsets: colOffsets } = layout
  const todayIdx = daysBetweenIso(tlStart, os.todayISO)
  const totalW = TL_LABEL + layout.total
  const todayLineLeft = TL_LABEL + (colOffsets[todayIdx] ?? 0) + Math.floor((colWidths[todayIdx] ?? 0) / 2)

  function panDays(direction: -1 | 1) {
    const el = canvasRef.current
    if (!el) return
    let i = 0
    let acc = 0
    while (i < colWidths.length && acc + (colWidths[i] ?? 0) <= el.scrollLeft) {
      acc += colWidths[i] ?? 0
      i += 1
    }
    let dist = 0
    if (direction > 0) {
      for (let n = 0; n < 7 && i + n < colWidths.length; n += 1) dist += colWidths[i + n] ?? 0
    } else {
      for (let n = 1; n <= 7 && i - n >= 0; n += 1) dist += colWidths[i - n] ?? 0
    }
    el.scrollBy({ left: direction * dist, behavior: "smooth" })
  }

  useEffect(() => {
    const vp = canvasRef.current
    if (!vp) return
    vp.scrollLeft = Math.max(0, todayLineLeft - vp.clientWidth / 2)
  }, [os.tlRecenter, todayLineLeft])

  useEffect(() => {
    const state = location.state as { focusTimeline?: number } | null
    if (!state?.focusTimeline) return
    const timer = window.setTimeout(() => {
      const tl = document.getElementById("timeline-section")
      if (!tl) return
      tl.scrollIntoView({ behavior: "smooth", block: "center" })
      tl.classList.add("tl-focus-ring")
      window.setTimeout(() => tl.classList.remove("tl-focus-ring"), 1800)
    }, 120)
    return () => window.clearTimeout(timer)
  }, [location.state])

  return (
    <section id="timeline-section" className="init-reveal saas-card p-5" style={{ animationDelay: "0.14s" }}>
      <div className="flex flex-col justify-between gap-3 border-b border-subtle pb-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-base font-semibold text-white">Credit Card Due, Borrow & Income Timeline</h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-[#94a3b8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-3 rounded-[2px] border border-[#f07178]/45 bg-[#f07178]/20" />
              <span>Before Statement</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-3 rounded-[2px] border border-[#76b9f0]/45 bg-[#76b9f0]/20" />
              <span>After Statement</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-3 rounded-[2px] border border-[#68d391]/45 bg-[#68d391]/20" />
              <span>Next Statement</span>
            </span>
            <div ref={incomeMenuRef} className="relative inline-flex items-center">
              <button
                type="button"
                aria-expanded={incomeMenuOpen}
                title="Click to change monthly income day"
                onClick={() => {
                  setIncomeDayDraft(String(os.incomeDay))
                  setIncomeMenuOpen((v) => !v)
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-[#94a3b8] transition-colors hover:bg-elevated hover:text-white"
              >
                <span className="h-2.5 w-0.5 rounded-full bg-accent-green" />
                <span>Income</span>
              </button>
              {incomeMenuOpen ? (
                <form
                  role="dialog"
                  aria-label="Set monthly income day"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const parsed = Number.parseInt(incomeDayDraft, 10)
                    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 31) {
                      os.setIncomeDay(parsed)
                      setIncomeMenuOpen(false)
                    }
                  }}
                  className="absolute top-full left-0 z-40 mt-1.5 w-52 space-y-2 rounded-xl border border-strong bg-surface p-3 shadow-2xl"
                >
                  <label className="block text-[11px] font-medium text-[#94a3b8]">
                    Income Day (1–31)
                    <input
                      type="number"
                      min={1}
                      max={31}
                      step={1}
                      required
                      aria-label="Income day of month"
                      value={incomeDayDraft}
                      onChange={(e) => setIncomeDayDraft(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 font-mono text-xs text-white focus:border-strong focus:outline-none"
                    />
                  </label>
                  <div className="text-[10px] text-[#64748b]">Shifts to previous weekday if weekend</div>
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIncomeMenuOpen(false)}
                      className="cursor-pointer rounded-md border border-subtle bg-canvas px-2 py-1 text-[10px] text-[#94a3b8] hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="cursor-pointer rounded-md bg-accent-green px-2.5 py-1 text-[10px] font-semibold text-[#13151a] hover:opacity-90"
                    >
                      Apply
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-subtle bg-canvas p-0.5 font-mono text-[11px]">
            <button type="button" title="Pan left 7 days" className="cursor-pointer rounded-md px-2 py-1 text-[#94a3b8] hover:bg-elevated hover:text-white" onClick={() => panDays(-1)}>‹ 7d</button>
            <button type="button" title="Center on Today" className="cursor-pointer rounded-md px-2 py-1 text-accent-red hover:bg-elevated" onClick={() => os.setTlRecenter((n) => n + 1)}>Today</button>
            <button type="button" title="Pan right 7 days" className="cursor-pointer rounded-md px-2 py-1 text-[#94a3b8] hover:bg-elevated hover:text-white" onClick={() => panDays(1)}>7d ›</button>
          </div>
        </div>
      </div>
      <div
        ref={canvasRef}
        id="timeline-canvas"
        className="relative mt-4 cursor-grab overflow-x-auto rounded-xl border border-subtle bg-canvas select-none active:cursor-grabbing"
        onMouseDown={(e) => {
          const el = canvasRef.current
          if (!el) return
          drag.current = { down: true, startX: e.pageX - el.offsetLeft, scroll: el.scrollLeft }
        }}
        onMouseMove={(e) => {
          if (!drag.current.down) return
          e.preventDefault()
          const el = canvasRef.current
          if (!el) return
          const x = e.pageX - el.offsetLeft
          el.scrollLeft = drag.current.scroll - (x - drag.current.startX)
        }}
        onMouseUp={() => { drag.current.down = false }}
        onMouseLeave={() => { drag.current.down = false }}
      >
        <div className="relative" style={{ width: totalW }}>
          <div className="flex items-stretch border-b border-subtle bg-surface/80">
            <div style={{ width: TL_LABEL }} className="sticky left-0 z-20 flex shrink-0 items-center border-r border-subtle bg-surface px-3 py-2 font-mono text-[10px] tracking-wider text-[#64748b] uppercase">Account</div>
            <div className="flex">
              {Array.from({ length: tlDays }, (_, i) => {
                const iso = addDaysIso(tlStart, i)
                const dt = parseIsoDate(iso)
                const isToday = i === todayIdx
                const isIncome = incomeDateSet.has(iso)
                const colW = colWidths[i] ?? TL_COL_EVENT
                const isEventCol = colW >= TL_COL_EVENT
                const monthLabel = `${MONTH_SHORT[dt.getMonth()]} ${dt.getDate()}`
                return (
                  <div
                    key={iso}
                    title={isIncome ? `Monthly Income (${iso})` : monthLabel}
                    style={{ width: colW }}
                    className={cn(
                      "shrink-0 overflow-hidden border-l border-subtle/50 py-2 text-center font-mono",
                      isEventCol ? "text-[10px]" : "px-0 text-[9px]",
                      isToday ? "bg-[#f07178]/15 font-bold text-accent-red" : isIncome ? "bg-[#68d391]/15 font-bold text-accent-green" : "text-[#64748b]"
                    )}
                  >
                    <div className="truncate">{isEventCol ? monthLabel : dt.getDate()}</div>
                    {isToday && isIncome ? (
                      <div className="text-[9px] uppercase"><span className="text-accent-red">Today</span> · <span className="text-accent-green">Income</span></div>
                    ) : isToday ? (
                      <div className="text-[9px] text-accent-red uppercase">Today</div>
                    ) : isIncome ? (
                      <div className="text-[9px] text-accent-green uppercase">Income</div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
          <div className="relative">
            {lanes.map((lane) => {
              const stmtIdx = lane.statementDate ? daysBetweenIso(tlStart, lane.statementDate) : -1
              const nextStmtIdx = lane.nextStatementDate ? daysBetweenIso(tlStart, lane.nextStatementDate) : -1
              const hasStmtCut = Boolean(lane.statementDate)
              const hasNextStmtCut = Boolean(lane.nextStatementDate)
              return (
                <div key={lane.name} className="flex h-14 items-stretch border-t border-subtle/60">
                  <div style={{ width: TL_LABEL }} className="sticky left-0 z-20 flex shrink-0 flex-col justify-center border-r border-subtle bg-surface/95 px-3">
                    <div className="truncate text-xs font-semibold text-white">{lane.name}</div>
                    <div className="truncate font-mono text-[10px] text-[#64748b]">{lane.sub}</div>
                  </div>
                  <div className="relative flex flex-1">
                    {Array.from({ length: tlDays }, (_, i) => {
                      const isBeforeStmt = hasStmtCut && i <= stmtIdx
                      const isNextStmt = hasNextStmtCut && i > nextStmtIdx
                      const colW = colWidths[i] ?? 0
                      const cellStyle = hasStmtCut
                        ? isBeforeStmt
                          ? { width: colW, backgroundColor: "rgba(240,113,120,0.065)", boxShadow: "inset 0 2px 0 rgba(240,113,120,0.24)" }
                          : isNextStmt
                            ? { width: colW, backgroundColor: "rgba(104,211,145,0.075)", boxShadow: "inset 0 2px 0 rgba(104,211,145,0.28)" }
                            : { width: colW, backgroundColor: "rgba(118,185,240,0.075)", boxShadow: "inset 0 2px 0 rgba(118,185,240,0.28)" }
                        : { width: colW }
                      const cellTitle = hasStmtCut
                        ? isBeforeStmt
                          ? `Before Statement (Cut ${lane.statementDate})`
                          : isNextStmt
                            ? `Next Statement (From ${addDaysIso(lane.nextStatementDate, 1)})`
                            : `After Statement (${addDaysIso(lane.statementDate, 1)} – ${lane.nextStatementDate})`
                        : undefined
                      return (
                        <div
                          key={i}
                          title={cellTitle}
                          style={cellStyle}
                          className={cn("h-full shrink-0 border-l border-subtle/35", !hasStmtCut && i === todayIdx && "bg-[#f07178]/5")}
                        />
                      )
                    })}
                    {hasStmtCut && stmtIdx >= 0 && stmtIdx < tlDays - 1 ? (
                      <div
                        title={`Statement Cut: ${lane.statementDate}`}
                        style={{ left: colOffsets[stmtIdx + 1] }}
                        className="pointer-events-none absolute top-0 bottom-0 z-[5] w-0 border-l-[1.5px] border-dashed border-accent-blue/50"
                      />
                    ) : null}
                    {hasNextStmtCut && nextStmtIdx >= 0 && nextStmtIdx < tlDays - 1 ? (
                      <div
                        title={`Next Statement Cut: ${lane.nextStatementDate}`}
                        style={{ left: colOffsets[nextStmtIdx + 1] }}
                        className="pointer-events-none absolute top-0 bottom-0 z-[5] w-0 border-l-[1.5px] border-dashed border-accent-green/50"
                      />
                    ) : null}
                    {Array.from(
                      lane.events.reduce((map, ev) => {
                        const list = map.get(ev.date)
                        if (list) list.push(ev)
                        else map.set(ev.date, [ev])
                        return map
                      }, new Map<string, typeof lane.events>())
                    ).map(([date, dayEvents]) => {
                      const idx = daysBetweenIso(tlStart, date)
                      if (idx < 0 || idx >= tlDays) return null
                      const colW = colWidths[idx] ?? 0
                      return (
                        <div
                          key={`${lane.name}-${date}`}
                          style={{ left: (colOffsets[idx] ?? 0) + 3, width: Math.max(16, colW - 6) }}
                          className="absolute top-1.5 bottom-1.5 flex items-stretch gap-1"
                        >
                          {dayEvents.map((ev) => (
                            <div
                              key={`${lane.name}-${ev.key}`}
                              title={ev.fullTitle}
                              className={cn(
                                "flex min-w-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-lg px-1.5 text-center font-mono leading-tight",
                                ev.badge
                              )}
                            >
                              <span className="max-w-full truncate text-[9px] font-semibold tracking-wide uppercase">{ev.label}</span>
                              <span className="max-w-full truncate text-[10px] font-bold tabular-nums">{ev.amtStr}</span>
                            </div>
                          ))}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
            <div
              data-testid="timeline-today-line"
              style={{ left: todayLineLeft }}
              className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-accent-red shadow-[0_0_8px_rgba(240,113,120,0.65)]"
            />
            {incomeDates.map((iso) => {
              const idx = daysBetweenIso(tlStart, iso)
              if (idx < 0 || idx >= tlDays) return null
              const lineLeft = TL_LABEL + (colOffsets[idx] ?? 0) + Math.floor((colWidths[idx] ?? 0) / 2)
              return (
                <div
                  key={`income-line-${iso}`}
                  title={`Monthly Income (${iso})`}
                  style={{ left: lineLeft }}
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-accent-green shadow-[0_0_8px_rgba(104,211,145,0.65)]"
                />
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
