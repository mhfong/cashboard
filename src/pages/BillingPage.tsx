import { useMemo, useState } from "react"
import { PageTitle } from "@/components/ledger/PageTitle.tsx"
import { addDaysIso, formatHkdInt } from "@/os/format.ts"
import { getCardBorrowDate, getCardStatementDue, getCardTotalSpent } from "@/os/logic.ts"
import { useOs } from "@/os/store.tsx"
import type { CreditCard } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

const CARD_TONES = ["from-[#3a1d1a] to-[#1b1e26]", "from-[#1a2a3a] to-[#1b1e26]", "from-[#1a2e28] to-[#1b1e26]", "from-[#2a1d3a] to-[#1b1e26]"]

export function BillingPage() {
  const os = useOs()
  const dueCards = os.creditCards.filter((c) => getCardStatementDue(c) > 0 && !c.paidThisCycle)
  const nextCard = [...dueCards].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
  const cash = os.kpis.totalCash
  const nextDue = nextCard ? getCardStatementDue(nextCard) : 0
  const covered = cash >= nextDue

  function payCard(card: CreditCard) {
    os.setCreditCards((prev) => prev.map((c) => c.id === card.id ? { ...c, paidThisCycle: true, statementBalance: 0, unpaidBalance: getCardTotalSpent(c) - getCardStatementDue(c) } : c))
    os.setStmtNotice(true)
            os.toast("Statement Paid", `${card.name} preview payment — no external bank connection or fund movement is triggered`, "badge-blue")
  }
  function borrowCard(card: CreditCard) {
    const amt = Math.min(card.maxBorrowCredit, 5000)
    os.setCreditCards((prev) => prev.map((c) => c.id === card.id ? { ...c, borrowScheduled: true, borrowedThisCycle: true } : c))
    os.setBorrowLoanBalance((v) => v + amt)
    os.toast("Borrow Scheduled", `${card.name} +${formatHkdInt(amt)} preview loan`, "badge-gold")
  }

  function saveCard() {
    const d = os.cardModal
    if (!d) return
    if (d.id) {
      os.setCreditCards((prev) => prev.map((c) => c.id === d.id ? {
        ...c,
        creditLimit: Number(d.creditLimit) || c.creditLimit,
        maxBorrowCredit: Number(d.maxBorrowCredit) || 0,
        statementBalance: Number(d.statementBalance) || 0,
        postStatementSpent: Number(d.postStatementSpent) || 0,
        unpaidBalance: (Number(d.statementBalance) || 0) + (Number(d.postStatementSpent) || 0),
        statementDate: d.statementDate,
        dueDate: d.dueDate,
      } : c))
      os.toast("Card Updated", "Dates sync across Timeline & Calendar", "badge-amber")
    } else {
      const id = `cc-${Date.now()}`
      os.setCreditCards((prev) => [...prev, {
        id,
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
      }])
      os.toast("Card Added", d.name || "New Card", "badge-green")
    }
    os.setCardModal(null)
  }

  return (
    <main className="mx-auto w-full max-w-[1540px] flex-1 space-y-5 p-4 pb-24 sm:p-6 lg:pb-6">
      <PageTitle title="Billing" />
      {os.stmtNotice ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#76b9f0]/30 bg-[#76b9f0]/10 p-3.5 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="rounded badge-blue px-2 py-0.5 font-mono text-[10px]">Preview Notice</span>
            <span className="text-[#e2e8f0]">Statement preview is read-only in the preview shell. No external bank connection or fund movement is triggered.</span>
          </div>
          <button type="button" className="cursor-pointer px-1.5 font-mono text-[#94a3b8]" onClick={() => os.setStmtNotice(false)}>✕</button>
        </div>
      ) : null}

      <section className="init-reveal rounded-xl border border-subtle bg-surface p-4 sm:p-5" style={{ animationDelay: "0.02s" }}>
        {nextCard ? (
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded badge-amber px-2 py-0.5 font-mono text-[10px]">Next Due</span>
                <h2 className="text-sm font-semibold text-white">{nextCard.name} ···· {nextCard.last4}</h2>
              </div>
              <p className="mt-1 text-xs text-[#94a3b8]">
                Statement {formatHkdInt(nextDue)} due {nextCard.dueDate}. Cash coverage {covered ? "is sufficient" : "is short"} ({formatHkdInt(cash)} vs {formatHkdInt(nextDue)}).
              </p>
            </div>
            <span className={cn("rounded px-2 py-1 font-mono text-[11px]", covered ? "badge-green" : "badge-red")}>{covered ? "Cash covers due" : "Cash shortfall"}</span>
          </div>
        ) : (
          <p className="text-xs text-[#94a3b8]">No unpaid statements in this preview cycle.</p>
        )}
      </section>

      <section className="init-reveal saas-card space-y-4 p-5" style={{ animationDelay: "0.05s" }}>
        <div className="flex flex-col justify-between gap-3 border-b border-subtle pb-3.5 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-white">Credit Cards</h2>
              <span className="rounded badge-cyan px-2 py-0.5 font-mono text-[10px]">{os.creditCards.length} Active</span>
            </div>
            <p className="mt-0.5 text-xs text-[#64748b]">Statement & Due Date edits sync across Timeline & Calendar</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="cursor-pointer rounded-lg badge-purple px-3 py-1.5 text-xs font-semibold hover:opacity-90" onClick={() => os.toast("Borrow Date Automation", "Preview-only borrow dates aligned to statement + 1d", "badge-purple")}>Run Borrow Date Automation</button>
            <button type="button" className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent-orange px-3.5 py-1.5 text-xs font-semibold text-[#13151a] hover:bg-[#eda772]" onClick={() => os.setCardModal({ id: null, name: "", last4: "", creditLimit: "80000", maxBorrowCredit: "12000", statementBalance: "0", postStatementSpent: "0", statementDate: "2026-11-25", dueDate: "2026-12-10" })}>
              <span>+</span><span>Add New Card</span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          {os.creditCards.map((card, i) => {
            const due = getCardStatementDue(card)
            const spent = getCardTotalSpent(card)
            const util = card.creditLimit > 0 ? (spent / card.creditLimit) * 100 : 0
            const expanded = os.expandedCardIds.includes(card.id)
            return (
              <div key={card.id} className="billing-card-item cursor-pointer rounded-xl border border-subtle bg-canvas p-4" onClick={() => os.setExpandedCardIds((ids) => ids.includes(card.id) ? ids.filter((id) => id !== card.id) : [...ids, card.id])}>
                <div className={cn("rounded-xl bg-gradient-to-br p-4", CARD_TONES[i % CARD_TONES.length])}>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-sm font-semibold text-white">{card.name}</div>
                      <div className="mt-1 font-mono text-xs tracking-[0.2em] text-[#94a3b8]">···· {card.last4}</div>
                    </div>
                    <span className="billing-card-edit-hint font-mono text-[10px] text-accent-orange">Edit</span>
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <div className="font-mono text-[10px] text-[#64748b]">STATEMENT DUE</div>
                      <div className="font-mono text-lg font-semibold text-white tabular-nums">{formatHkdInt(due)}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-[10px] text-[#64748b]">UTIL {util.toFixed(0)}%</div>
                      <div className="font-mono text-[11px] text-[#94a3b8]">Due {card.dueDate}</div>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2 text-xs">
                  <button type="button" className="flex-1 rounded-lg badge-blue px-2 py-1.5 font-semibold" onClick={(e) => { e.stopPropagation(); payCard(card) }}>Pay Statement</button>
                  <button type="button" className="flex-1 rounded-lg badge-gold px-2 py-1.5 font-semibold" onClick={(e) => { e.stopPropagation(); borrowCard(card) }}>Borrow</button>
                  <button type="button" className="rounded-lg border border-subtle bg-elevated px-2 py-1.5 text-[#94a3b8]" onClick={(e) => { e.stopPropagation(); os.setCardModal({ id: card.id, name: card.name, last4: card.last4, creditLimit: String(card.creditLimit), maxBorrowCredit: String(card.maxBorrowCredit), statementBalance: String(card.statementBalance), postStatementSpent: String(card.postStatementSpent), statementDate: card.statementDate, dueDate: card.dueDate }) }}>Edit</button>
                </div>
                <div className={cn("card-expand-wrap", expanded && "is-expanded")}>
                  <div className="card-expand-inner space-y-2 text-xs">
                    <div className="flex justify-between text-[#94a3b8]"><span>Credit limit</span><span className="font-mono text-white">{formatHkdInt(card.creditLimit)}</span></div>
                    <div className="flex justify-between text-[#94a3b8]"><span>Post-cut spent</span><span className="font-mono text-white">{formatHkdInt(card.postStatementSpent)}</span></div>
                  </div>
                </div>
              </div>
            )
          })}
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
                <tr key={bill.id}>
                  <td className="py-2.5 pl-3 font-medium text-white">{bill.name}</td>
                  <td className="px-3 font-mono text-[#94a3b8]">{bill.dueDate}</td>
                  <td className="px-3 text-right font-mono tabular-nums">{formatHkdInt(bill.amount)}</td>
                  <td className="px-3"><span className={cn("rounded px-2 py-0.5 font-mono text-[10px]", bill.status === "Paid" ? "badge-green" : bill.status === "Due Soon" ? "badge-amber" : "badge-blue")}>{bill.status}</span></td>
                  <td className="pr-2 text-right">
                    {bill.status !== "Paid" ? (
                      <button type="button" className="text-accent-green hover:underline" onClick={() => {
                        os.setBills((prev) => prev.map((b) => b.id === bill.id ? { ...b, status: "Paid" } : b))
                        os.setTransactions((prev) => [{ id: `tx-${Date.now()}`, date: os.todayISO, description: bill.name, category: bill.category, status: "Paid", amount: -bill.amount, source: "HSBC Checking" }, ...prev])
                        os.toast("Bill Paid", bill.name, "badge-green")
                      }}>Mark paid</button>
                    ) : <span className="text-[#64748b]">—</span>}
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
                <h3 className="text-sm font-semibold text-white">{os.cardModal.id ? "Edit Credit Card" : "Add Credit Card"}</h3>
                <p className="mt-0.5 font-mono text-[11px] text-[#64748b]">Updates sync across Timeline & Calendar</p>
              </div>
              <button type="button" className="font-mono text-[#94a3b8]" onClick={() => os.setCardModal(null)}>✕</button>
            </div>
            <form className="mt-4 space-y-3 text-xs" onSubmit={(e) => { e.preventDefault(); saveCard() }}>
              {!os.cardModal.id ? (
                <div className="grid grid-cols-3 gap-3">
                  <label className="col-span-2 block text-[#94a3b8]">Card Name<input required value={os.cardModal.name} onChange={(e) => os.setCardModal({ ...os.cardModal!, name: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-white" /></label>
                  <label className="block text-[#94a3b8]">Last 4<input value={os.cardModal.last4} maxLength={4} onChange={(e) => os.setCardModal({ ...os.cardModal!, last4: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white" /></label>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-[#94a3b8]">Credit Limit (HK$)<input required type="number" value={os.cardModal.creditLimit} onChange={(e) => os.setCardModal({ ...os.cardModal!, creditLimit: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white" /></label>
                <label className="block text-[#94a3b8]">Max Borrow (HK$)<input required type="number" value={os.cardModal.maxBorrowCredit} onChange={(e) => os.setCardModal({ ...os.cardModal!, maxBorrowCredit: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white" /></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-[#94a3b8]">Statement Due (HK$)<input required type="number" value={os.cardModal.statementBalance} onChange={(e) => os.setCardModal({ ...os.cardModal!, statementBalance: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white" /></label>
                <label className="block text-[#94a3b8]">Post-Cut Spent (HK$)<input required type="number" value={os.cardModal.postStatementSpent} onChange={(e) => os.setCardModal({ ...os.cardModal!, postStatementSpent: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white" /></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-[#94a3b8]">Statement Date<input required type="date" value={os.cardModal.statementDate} onChange={(e) => os.setCardModal({ ...os.cardModal!, statementDate: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white" /></label>
                <label className="block text-[#94a3b8]">Due Date<input required type="date" value={os.cardModal.dueDate} onChange={(e) => os.setCardModal({ ...os.cardModal!, dueDate: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white" /></label>
              </div>
              <div className="flex justify-end gap-2 border-t border-subtle pt-2">
                <button type="button" className="rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-[#94a3b8]" onClick={() => os.setCardModal(null)}>Cancel</button>
                <button type="submit" className="rounded-lg bg-accent-orange px-3.5 py-1.5 font-semibold text-[#13151a]">{os.cardModal.id ? "Update Card" : "Add Card"}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  )
}

function TimelineSection() {
  const os = useOs()
  const days = useMemo(() => Array.from({ length: 21 }, (_, i) => addDaysIso(os.todayISO, i - 7 + os.tlOffset)), [os.todayISO, os.tlOffset])
  const [drag, setDrag] = useState<{ id: string; kind: "due" | "borrow" } | null>(null)

  return (
    <section id="timeline-section" className="init-reveal saas-card p-5" style={{ animationDelay: "0.14s" }}>
      <div className="flex flex-col justify-between gap-3 border-b border-subtle pb-4 lg:flex-row lg:items-center">
        <h2 className="text-base font-semibold text-white">Credit Card Due, Borrow & Income Timeline</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 text-[11px] font-medium">
            {(["all", "due", "borrow"] as const).map((f) => (
              <button key={f} type="button" className={cn("cursor-pointer rounded-lg px-2.5 py-1", os.tlFilter === f ? "border border-strong bg-elevated text-white" : "border border-subtle bg-surface text-[#94a3b8]")} onClick={() => os.setTlFilter(f)}>
                {f === "all" ? "All" : f === "due" ? "Due Dates" : "Borrow Dates"}
              </button>
            ))}
          </div>
          <div className="inline-flex items-center rounded-lg border border-subtle bg-canvas p-0.5 font-mono text-[11px]">
            <button type="button" className="cursor-pointer rounded-md px-2 py-1 text-[#94a3b8]" onClick={() => os.setTlOffset((v) => v - 7)}>‹ 7d</button>
            <button type="button" className="cursor-pointer rounded-md px-2 py-1 text-accent-red" onClick={() => os.setTlOffset(0)}>Today</button>
            <button type="button" className="cursor-pointer rounded-md px-2 py-1 text-[#94a3b8]" onClick={() => os.setTlOffset((v) => v + 7)}>7d ›</button>
          </div>
        </div>
      </div>
      <div className="relative mt-4 cursor-grab overflow-x-auto rounded-xl border border-subtle bg-canvas select-none">
        <div className="relative min-w-[920px] p-3">
          <div className="mb-2 grid gap-1" style={{ gridTemplateColumns: "repeat(21, minmax(0, 1fr))" }}>
            {days.map((iso) => (
              <div key={iso} className={cn("text-center font-mono text-[10px]", iso === os.todayISO ? "text-accent-orange" : "text-[#64748b]")}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (!drag) return
                  os.setCreditCards((prev) => prev.map((c) => c.id !== drag.id ? c : drag.kind === "due" ? { ...c, dueDate: iso } : { ...c, statementDate: addDaysIso(iso, -1) }))
                  setDrag(null)
                }}
              >
                {iso.slice(8)}
              </div>
            ))}
          </div>
          {os.creditCards.map((card) => {
            const due = card.dueDate
            const borrow = getCardBorrowDate(card)
            const showDue = os.tlFilter !== "borrow"
            const showBorrow = os.tlFilter !== "due"
            return (
              <div key={card.id} className="mb-2 grid gap-1" style={{ gridTemplateColumns: "repeat(21, minmax(0, 1fr))" }}>
                {days.map((iso) => (
                  <div key={iso} className="flex h-8 items-center justify-center">
                    {showDue && iso === due ? (
                      <button draggable type="button" className="rounded badge-amber px-1 font-mono text-[9px]" onDragStart={() => setDrag({ id: card.id, kind: "due" })}>{card.last4}</button>
                    ) : showBorrow && borrow === iso ? (
                      <button draggable type="button" className="rounded badge-gold px-1 font-mono text-[9px]" onDragStart={() => setDrag({ id: card.id, kind: "borrow" })}>B</button>
                    ) : iso === "2026-11-28" && os.tlFilter === "all" ? (
                      <span className="rounded badge-green px-1 font-mono text-[9px]">INC</span>
                    ) : null}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}