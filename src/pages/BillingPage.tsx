import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { AlignedReminderBanner } from "@/components/os/AlignedReminderBanner.tsx"
import { BillingCardItem } from "@/components/os/BillingCardItem.tsx"
import { CreditTimeline } from "@/components/os/CreditTimeline.tsx"
import { addMonthsIso, formatHkdInt } from "@/os/format.ts"
import {
  borrowDescriptionForCard,
  clampDayOfMonth,
  dayOfMonthFromIso,
  evaluateCardBorrow,
  getCardPostSpent,
  getCardStatementDue,
  nextTxId,
  resolveCardCycleDates,
} from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import { newRecordId } from "@/os/supabase.ts"
import { useOs } from "@/os/store.tsx"
import type { CreditCard } from "@/os/types.ts"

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

      <CreditTimeline />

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
