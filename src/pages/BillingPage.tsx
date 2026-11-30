import { useEffect, useMemo, useRef } from "react"
import { useLocation } from "react-router"
import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { AlignedReminderBanner } from "@/components/os/AlignedReminderBanner.tsx"
import { addDaysIso, daysBetweenIso, formatCardLast4, formatHkdInt, formatSignedHkdDec, parseIsoDate } from "@/os/format.ts"
import {
  TL_COL_EVENT,
  dueCountdownLabel,
  getCardPostSpent,
  getCardStatementDue,
  nextIncomeIso,
  nextTxId,
  timelineColumnLayout,
  timelineCycleForCard,
} from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import { useOs } from "@/os/store.tsx"
import type { CreditCard } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

const TL_LABEL = 140
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export function BillingPage() {
  const os = useOs()

  function payCard(card: CreditCard) {
    const due = getCardStatementDue(card)
    if (due <= 0) return
    const prevCard = card
    const prevCash = os.cashAccounts[0]?.balance
    let txId = ""
    os.setCreditCards((prev) =>
      prev.map((c) =>
        c.id === card.id
          ? { ...c, statementBalance: 0, unpaidBalance: getCardPostSpent(c), paidThisCycle: true }
          : c
      )
    )
    os.setCashAccounts((prev) =>
      prev.map((account, i) => (i === 0 ? { ...account, balance: account.balance - due } : account))
    )
    os.setTransactions((prev) => {
      txId = nextTxId(prev)
      return [
        {
          id: txId,
          date: os.todayISO,
          description: `${card.name} Statement Settlement`,
          category: "Credit Payment",
          status: "Paid",
          amount: -due,
          source: "Others",
        },
        ...prev,
      ]
    })
    os.toast("Statement Paid", `${card.name} (${formatHkdInt(due)}) settled`, "badge-green", () => {
      os.setCreditCards((prev) => prev.map((c) => (c.id === prevCard.id ? prevCard : c)))
      os.setCashAccounts((prev) =>
        prev.map((account, i) => (i === 0 && prevCash != null ? { ...account, balance: prevCash } : account))
      )
      os.setTransactions((prev) => prev.filter((tx) => tx.id !== txId))
    })
  }

  function borrowCard(card: CreditCard) {
    if (card.borrowedThisCycle) return
    const maxBorrow = Math.max(0, Number(card.maxBorrowCredit) || 0)
    if (maxBorrow <= 0) return
    const prevCard = card
    const prevCash = os.cashAccounts[0]?.balance
    const prevLoan = os.borrowLoanBalance
    let txId = ""
    os.setCreditCards((prev) =>
      prev.map((c) => {
        if (c.id !== card.id) return c
        const post = getCardPostSpent(c) + maxBorrow
        return {
          ...c,
          borrowedThisCycle: true,
          postStatementSpent: post,
          unpaidBalance: getCardStatementDue(c) + post,
        }
      })
    )
    os.setCashAccounts((prev) =>
      prev.map((account, i) => (i === 0 ? { ...account, balance: account.balance + maxBorrow } : account))
    )
    os.setBorrowLoanBalance((v) => v + maxBorrow)
    os.setTransactions((prev) => {
      txId = nextTxId(prev)
      return [
        {
          id: txId,
          date: os.todayISO,
          description: `${card.name} Max Borrow Draw`,
          category: "Loan",
          status: "Cleared",
          amount: maxBorrow,
          source: canonicalPaymentMethod(card.name),
        },
        ...prev,
      ]
    })
    os.toast(
      "Borrow Completed",
      `Borrowed ${formatHkdInt(maxBorrow)} from ${card.name} (1/1 used this month)`,
      "badge-purple",
      () => {
        os.setCreditCards((prev) => prev.map((c) => (c.id === prevCard.id ? prevCard : c)))
        os.setCashAccounts((prev) =>
          prev.map((account, i) => (i === 0 && prevCash != null ? { ...account, balance: prevCash } : account))
        )
        os.setBorrowLoanBalance(prevLoan)
        os.setTransactions((prev) => prev.filter((tx) => tx.id !== txId))
      }
    )
  }

  function saveCard() {
    const d = os.cardModal
    if (!d) return
    if (d.id) {
      os.setCreditCards((prev) =>
        prev.map((c) =>
          c.id === d.id
            ? {
                ...c,
                creditLimit: Math.max(500, Number(d.creditLimit) || c.creditLimit),
                maxBorrowCredit: Math.max(0, Number(d.maxBorrowCredit) || 0),
                statementBalance: Math.max(0, Number(d.statementBalance) || 0),
                postStatementSpent: Math.max(0, Number(d.postStatementSpent) || 0),
                unpaidBalance: (Number(d.statementBalance) || 0) + (Number(d.postStatementSpent) || 0),
                statementDate: d.statementDate || c.statementDate,
                dueDate: d.dueDate || c.dueDate,
              }
            : c
        )
      )
      os.toast("Card Updated", `${d.name || "Card"} schedule synced across Timeline & Calendar`, "badge-blue")
    } else {
      os.setCreditCards((prev) => [
        ...prev,
        {
          id: `cc-${Date.now()}`,
          name: d.name || "New Card",
          last4: d.last4 || "0000",
          creditLimit: Number(d.creditLimit) || 80000,
          maxBorrowCredit: Number(d.maxBorrowCredit) || 0,
          statementBalance: Number(d.statementBalance) || 0,
          postStatementSpent: Number(d.postStatementSpent) || 0,
          unpaidBalance: (Number(d.statementBalance) || 0) + (Number(d.postStatementSpent) || 0),
          statementDate: d.statementDate,
          dueDate: d.dueDate,
          paidThisCycle: false,
          borrowScheduled: false,
          borrowedThisCycle: false,
        },
      ])
      os.toast("Card Added", d.name || "New Card", "badge-green")
    }
    os.setCardModal(null)
  }

  function openEdit(card: CreditCard) {
    os.setCardModal({
      id: card.id,
      name: card.name,
      last4: card.last4,
      creditLimit: String(card.creditLimit),
      maxBorrowCredit: String(card.maxBorrowCredit),
      statementBalance: String(getCardStatementDue(card)),
      postStatementSpent: String(getCardPostSpent(card)),
      statementDate: card.statementDate,
      dueDate: card.dueDate,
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
              onClick={() => os.setCardModal({ id: null, name: "", last4: "", creditLimit: "80000", maxBorrowCredit: "12000", statementBalance: "0", postStatementSpent: "0", statementDate: "2026-11-25", dueDate: "2026-12-10" })}
            >
              <span>+</span>
              <span className="sm:hidden">Add Card</span>
              <span className="hidden sm:inline">Add New Card</span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          {os.creditCards.map((card) => (
            <BillingCardItem key={card.id} card={card} onEdit={() => openEdit(card)} onBorrow={() => borrowCard(card)} onPay={() => payCard(card)} todayISO={os.todayISO} />
          ))}
        </div>
      </section>

      <TimelineSection />

      <section className="init-reveal saas-card space-y-4 p-5" style={{ animationDelay: "0.22s" }}>
        <div className="flex flex-col justify-between gap-2 border-b border-subtle pb-3.5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-white">Upcoming & Recurring Bills</h2>
            <p className="mt-0.5 text-xs text-[#64748b]">Marking a bill as paid updates status and automatically creates a matching outflow transaction</p>
          </div>
          <span className="self-start rounded badge-amber px-2 py-0.5 font-mono text-[10px] sm:self-center">Auto-Syncs Ledger</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-subtle text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                <th className="py-2.5 pr-3 pl-3">Bill Name</th>
                <th className="px-3 py-2.5">Due Date</th>
                <th className="px-3 py-2.5 text-right">Amount (HK$)</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="pr-2 pl-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle/60 text-xs">
              {os.bills.map((bill) => (
                <tr key={bill.id} className="transition-colors hover:bg-elevated/50">
                  <td className="py-3 pr-3 pl-3 font-medium text-white">{bill.name}</td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono text-[#94a3b8]">{bill.dueDate}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold text-accent-red tabular-nums">{formatSignedHkdDec(-bill.amount)}</td>
                  <td className="whitespace-nowrap px-3 py-3"><span className={cn("rounded px-2 py-0.5 font-mono text-[10px]", bill.status === "Paid" ? "badge-green" : bill.status === "Due Soon" ? "badge-red" : "badge-amber")}>{bill.status}</span></td>
                  <td className="whitespace-nowrap py-3 pr-2 pl-3 text-right">
                    {bill.status === "Paid" ? (
                      <button type="button" className="cursor-pointer rounded-lg border border-subtle bg-surface px-2.5 py-1 font-mono text-[11px] text-[#94a3b8] hover:bg-elevated hover:text-white" onClick={() => os.setStmtNotice(true)}>Preview</button>
                    ) : (
                      <button type="button" className="cursor-pointer rounded-lg badge-green px-2.5 py-1 font-mono text-[11px] font-semibold hover:opacity-90" onClick={() => {
                        const prevBill = bill
                        const prevCash = os.cashAccounts[0]?.balance
                        let txId = ""
                        os.setBills((prev) => prev.map((b) => b.id === bill.id ? { ...b, status: "Paid" } : b))
                        os.setCashAccounts((prev) => prev.map((account, i) => i === 0 ? { ...account, balance: account.balance - bill.amount } : account))
                        os.setTransactions((prev) => {
                          txId = nextTxId(prev)
                          return [{ id: txId, date: os.todayISO, description: `${bill.name} (Bill Payment)`, category: bill.category || "Bills", status: "Paid", amount: -bill.amount, source: "Others" }, ...prev]
                        })
                        os.toast("Bill Marked Paid", `${bill.name} synced to Transactions`, "badge-green", () => {
                          os.setBills((prev) => prev.map((b) => (b.id === prevBill.id ? prevBill : b)))
                          os.setCashAccounts((prev) =>
                            prev.map((account, i) => (i === 0 && prevCash != null ? { ...account, balance: prevCash } : account))
                          )
                          os.setTransactions((prev) => prev.filter((tx) => tx.id !== txId))
                        })
                      }}>Mark Paid</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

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
              {!os.cardModal.id ? (
                <div className="grid grid-cols-3 gap-3">
                  <label className="col-span-2 mb-1 block font-medium text-[#94a3b8]">Card Name<input required placeholder="e.g., Citi Cash Back" value={os.cardModal.name} onChange={(e) => os.setCardModal({ ...os.cardModal!, name: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-white placeholder-[#64748b] focus:border-strong focus:outline-none" /></label>
                  <label className="mb-1 block font-medium text-[#94a3b8]">Last 4<input placeholder="6420" value={os.cardModal.last4} maxLength={4} onChange={(e) => os.setCardModal({ ...os.cardModal!, last4: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white placeholder-[#64748b] focus:border-strong focus:outline-none" /></label>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <label className="mb-1 block font-medium text-[#94a3b8]">Credit Limit (HK$)<input required type="number" step="500" min={os.cardModal.id ? 500 : 1000} value={os.cardModal.creditLimit} onChange={(e) => os.setCardModal({ ...os.cardModal!, creditLimit: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
                <label className="mb-1 block font-medium text-[#94a3b8]">Max Borrow (HK$)<input required type="number" step="500" min="0" value={os.cardModal.maxBorrowCredit} onChange={(e) => os.setCardModal({ ...os.cardModal!, maxBorrowCredit: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="mb-1 block font-medium text-[#94a3b8]">Statement Due (HK$)<input required type="number" step="1" min="0" value={os.cardModal.statementBalance} onChange={(e) => os.setCardModal({ ...os.cardModal!, statementBalance: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
                <label className="mb-1 block font-medium text-[#94a3b8]">Post-Cut Spent (HK$)<input required type="number" step="1" min="0" value={os.cardModal.postStatementSpent} onChange={(e) => os.setCardModal({ ...os.cardModal!, postStatementSpent: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="mb-1 block font-medium text-[#94a3b8]">Statement Date<input required type="date" value={os.cardModal.statementDate} onChange={(e) => os.setCardModal({ ...os.cardModal!, statementDate: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
                <label className="mb-1 block font-medium text-[#94a3b8]">Due Date<input required type="date" value={os.cardModal.dueDate} onChange={(e) => os.setCardModal({ ...os.cardModal!, dueDate: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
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

function BillingCardItem({
  card,
  onEdit,
  onBorrow,
  onPay,
  todayISO,
}: {
  card: CreditCard
  onEdit: () => void
  onBorrow: () => void
  onPay: () => void
  todayISO: string
}) {
  const down = useRef({ x: 0, y: 0, hadSelection: false })
  const editTimer = useRef<number | null>(null)

  useEffect(() => () => {
    if (editTimer.current) window.clearTimeout(editTimer.current)
  }, [])

  const stmtDue = getCardStatementDue(card)
  const postSpent = getCardPostSpent(card)
  const totalSpent = stmtDue + postSpent
  const limit = Math.max(1, Number(card.creditLimit) || 1)
  const beforePct = Math.min(100, (stmtDue / limit) * 100)
  const afterPct = Math.min(Math.max(0, 100 - beforePct), (postSpent / limit) * 100)
  const maxBorrow = Math.max(0, Number(card.maxBorrowCredit) || 0)
  const canBorrow = maxBorrow > 0 && !card.borrowedThisCycle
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
  const borrowLabel = card.borrowedThisCycle ? "Borrowed" : maxBorrow > 0 ? "Borrow" : "No Borrow"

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
            {formatCardLast4(card.last4) ? (
              <span className="billing-card-text shrink-0 font-mono text-[11px] text-[#64748b]">{formatCardLast4(card.last4)}</span>
            ) : null}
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
          <button
            type="button"
            title={canBorrow ? `1-time borrow max limit (${formatHkdInt(maxBorrow)}) this month` : card.borrowedThisCycle ? "Already borrowed this month" : "No borrow limit set"}
            disabled={!canBorrow}
            className={cn("rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold", canBorrow ? "badge-red cursor-pointer hover:opacity-90" : "cursor-not-allowed border border-subtle bg-surface text-[#64748b]")}
            onClick={(e) => { e.stopPropagation(); onBorrow() }}
          >
            {borrowLabel}
          </button>
          <button
            type="button"
            disabled={stmtDue <= 0}
            className={cn("rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold", stmtDue > 0 ? "badge-green cursor-pointer hover:opacity-90" : "cursor-not-allowed border border-subtle bg-surface text-[#64748b]")}
            onClick={(e) => { e.stopPropagation(); onPay() }}
          >
            {stmtDue > 0 ? "Pay Due" : "Paid"}
          </button>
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
    </div>
  )
}

function TimelineSection() {
  const os = useOs()
  const location = useLocation()
  const canvasRef = useRef<HTMLDivElement>(null)
  const drag = useRef({ down: false, startX: 0, scroll: 0 })
  const incomeISO = nextIncomeIso(os.todayISO)
  const lanes = useMemo(() => {
    return os.creditCards.map((c) => {
      const cycle = timelineCycleForCard(c, os.todayISO)
      const events: { date: string; label: string; amtStr: string; fullTitle: string; badge: string }[] = []
      const dueAmt = getCardStatementDue(c)
      if (dueAmt > 0 && (os.tlFilter === "all" || os.tlFilter === "due")) {
        events.push({
          date: cycle.dueDate,
          label: "Due",
          amtStr: `$${Math.round(dueAmt).toLocaleString("en-US")}`,
          fullTitle: `${c.name} Payment Due · ${formatHkdInt(dueAmt)} (${cycle.dueDate})`,
          badge: "badge-red",
        })
      }
      if (cycle.borrowDate && c.maxBorrowCredit > 0 && (os.tlFilter === "all" || os.tlFilter === "borrow")) {
        events.push({
          date: cycle.borrowDate,
          label: "Borrow",
          amtStr: `$${Math.round(c.maxBorrowCredit).toLocaleString("en-US")}`,
          fullTitle: `${c.name} Borrow Window · ${formatHkdInt(c.maxBorrowCredit)} (${cycle.borrowDate})`,
          badge: "badge-green",
        })
      }
      return {
        name: c.name,
        sub: formatCardLast4(c.last4)
          ? `${formatCardLast4(c.last4)} · Cut ${cycle.statementDate.slice(5)}`
          : `Cut ${cycle.statementDate.slice(5)}`,
        statementDate: cycle.statementDate,
        events,
      }
    })
  }, [os.creditCards, os.tlFilter, os.todayISO])
  const layout = useMemo(() => {
    const eventDates = [
      incomeISO,
      ...lanes.flatMap((lane) => [lane.statementDate, ...lane.events.map((event) => event.date)]),
    ]
    return timelineColumnLayout(os.todayISO, eventDates)
  }, [incomeISO, lanes, os.todayISO])
  const { start: tlStart, days: tlDays, widths: colWidths, offsets: colOffsets } = layout
  const todayIdx = daysBetweenIso(tlStart, os.todayISO)
  const incomeIdx = daysBetweenIso(tlStart, incomeISO)
  const totalW = TL_LABEL + layout.total
  const todayLineLeft = TL_LABEL + (colOffsets[todayIdx] ?? 0) + Math.floor((colWidths[todayIdx] ?? 0) / 2)
  const incomeLineLeft = TL_LABEL + (colOffsets[incomeIdx] ?? 0) + Math.floor((colWidths[incomeIdx] ?? 0) / 2)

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
              <span className="h-2.5 w-0.5 rounded-full bg-accent-red" />
              <span>Today</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-0.5 rounded-full bg-accent-green" />
              <span>Income (28th)</span>
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 text-[11px] font-medium">
            {(["all", "due", "borrow"] as const).map((f) => (
              <button key={f} type="button" className={cn("cursor-pointer rounded-lg px-2.5 py-1", os.tlFilter === f ? "border border-strong bg-elevated text-white" : "border border-subtle bg-surface text-[#94a3b8] hover:text-white")} onClick={() => os.setTlFilter(f)}>
                {f === "all" ? "All" : f === "due" ? "Due Dates" : "Borrow Dates"}
              </button>
            ))}
          </div>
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
                const isIncome = i === incomeIdx
                const colW = colWidths[i] ?? TL_COL_EVENT
                const isEventCol = colW >= TL_COL_EVENT
                const monthLabel = `${MONTH_SHORT[dt.getMonth()]} ${dt.getDate()}`
                return (
                  <div
                    key={iso}
                    title={isIncome ? `Monthly Salary Direct Credit · +HK$ 58,000 (${incomeISO})` : monthLabel}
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
              const hasStmtCut = Boolean(lane.statementDate)
              return (
                <div key={lane.name} className="flex h-14 items-stretch border-t border-subtle/60">
                  <div style={{ width: TL_LABEL }} className="sticky left-0 z-20 flex shrink-0 flex-col justify-center border-r border-subtle bg-surface/95 px-3">
                    <div className="truncate text-xs font-semibold text-white">{lane.name}</div>
                    <div className="truncate font-mono text-[10px] text-[#64748b]">{lane.sub}</div>
                  </div>
                  <div className="relative flex flex-1">
                    {Array.from({ length: tlDays }, (_, i) => {
                      const isBeforeStmt = hasStmtCut && i <= stmtIdx
                      const colW = colWidths[i] ?? 0
                      const cellStyle = hasStmtCut
                        ? isBeforeStmt
                          ? { width: colW, backgroundColor: "rgba(240,113,120,0.065)", boxShadow: "inset 0 2px 0 rgba(240,113,120,0.24)" }
                          : { width: colW, backgroundColor: "rgba(118,185,240,0.075)", boxShadow: "inset 0 2px 0 rgba(118,185,240,0.28)" }
                        : { width: colW }
                      return (
                        <div
                          key={i}
                          title={hasStmtCut ? (isBeforeStmt ? `Before Statement (Cut ${lane.statementDate})` : `After Statement (Post-Cut ${lane.statementDate})`) : undefined}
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
                    {lane.events.map((ev) => {
                      const idx = daysBetweenIso(tlStart, ev.date)
                      if (idx < 0 || idx >= tlDays) return null
                      const colW = colWidths[idx] ?? 0
                      return (
                        <div
                          key={`${lane.name}-${ev.date}-${ev.label}`}
                          title={ev.fullTitle}
                          style={{ left: (colOffsets[idx] ?? 0) + 3, width: Math.max(16, colW - 6) }}
                          className={cn("absolute top-1.5 bottom-1.5 flex flex-col items-center justify-center overflow-hidden rounded-lg px-1.5 text-center font-mono leading-tight", ev.badge)}
                        >
                          <span className="max-w-full truncate text-[9px] font-semibold tracking-wide uppercase">{ev.label}</span>
                          <span className="max-w-full truncate text-[10px] font-bold tabular-nums">{ev.amtStr}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
            <div style={{ left: todayLineLeft }} className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-accent-red shadow-[0_0_8px_rgba(240,113,120,0.65)]" />
            {incomeIdx >= 0 && incomeIdx < tlDays ? (
              <div
                title={`Monthly Salary Direct Credit · +HK$ 58,000 (${incomeISO})`}
                style={{ left: incomeLineLeft }}
                className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-accent-green shadow-[0_0_8px_rgba(104,211,145,0.65)]"
              />
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}
