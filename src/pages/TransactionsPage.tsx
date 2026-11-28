import { useMemo, useState } from "react"
import { useNavigate } from "react-router"
import { PageTitle } from "@/components/ledger/PageTitle.tsx"
import { TX_CATEGORY_FILTERS } from "@/os/dummy.ts"
import { CategoryIcon } from "@/os/BrandMark.tsx"
import { formatMonthYear, formatSignedHkdDec, parseIsoDate, toIsoDate } from "@/os/format.ts"
import { categoryMeta, filterTransactions, nextTxId } from "@/os/logic.ts"
import { useOs } from "@/os/store.tsx"
import type { Transaction, TxFlow, TxRange } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

function groupByDate(rows: Transaction[]) {
  const map = new Map<string, Transaction[]>()
  for (const tx of rows) {
    const list = map.get(tx.date) ?? []
    list.push(tx)
    map.set(tx.date, list)
  }
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]))
}

export function TransactionsPage() {
  const os = useOs()
  const navigate = useNavigate()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerMonth, setPickerMonth] = useState(10)
  const [pickerYear, setPickerYear] = useState(2026)
  const filtered = useMemo(
    () =>
      filterTransactions(os.transactions, {
        todayISO: os.todayISO,
        range: os.txRange,
        flow: os.txFlow,
        search: os.txSearch,
        category: os.txCategory,
        dateStart: os.txDateStart,
        dateEnd: os.txDateEnd,
      }),
    [os.transactions, os.todayISO, os.txRange, os.txFlow, os.txSearch, os.txCategory, os.txDateStart, os.txDateEnd]
  )
  const grouped = groupByDate(filtered)
  const net = filtered.reduce((s, tx) => s + tx.amount, 0)
  const drawerTx = os.transactions.find((tx) => tx.id === os.txDrawerId) ?? null

  function pickDate(iso: string) {
    if (!os.txDateStart || (os.txDateStart && os.txDateEnd)) {
      os.setTxDateStart(iso)
      os.setTxDateEnd("")
    } else if (iso < os.txDateStart) {
      os.setTxDateEnd(os.txDateStart)
      os.setTxDateStart(iso)
    } else {
      os.setTxDateEnd(iso)
    }
  }

  function saveTx() {
    const draft = os.txModal
    if (!draft) return
    const amount = Math.abs(Number(draft.amount) || 0)
    if (!amount || !draft.description.trim()) return
    const signed = draft.flow === "income" ? amount : -amount
    if (draft.id) {
      os.setTransactions((prev) =>
        prev.map((tx) =>
          tx.id === draft.id
            ? { ...tx, date: draft.date, amount: signed, description: draft.description, category: draft.category, status: draft.status, source: draft.source }
            : tx
        )
      )
      os.toast("Transaction Updated", draft.description, "badge-blue")
    } else {
      const id = nextTxId(os.transactions)
      os.setTransactions((prev) => [
        { id, date: draft.date, amount: signed, description: draft.description, category: draft.category, status: draft.status, source: draft.source },
        ...prev,
      ])
      os.toast("Transaction Added", draft.description, "badge-green")
    }
    os.setTxModal(null)
  }

  const first = new Date(pickerYear, pickerMonth, 1)
  const pad = first.getDay()
  const dim = new Date(pickerYear, pickerMonth + 1, 0).getDate()
  const cells: (number | null)[] = [...Array(pad).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)]

  return (
    <main className="mx-auto w-full max-w-[1540px] flex-1 space-y-5 p-3.5 pb-24 sm:p-6 lg:pb-6">
      <PageTitle title="Transactions" />
      <section className="init-reveal saas-card space-y-4 p-4 sm:p-5" style={{ animationDelay: "0.05s" }}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-3.5 sm:pb-4">
          <h2 className="order-1 truncate text-base font-semibold text-white">Transactions</h2>
          <div className="order-3 flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:order-2 lg:ml-auto lg:w-auto">
            <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
              <div className="inline-flex shrink-0 rounded-lg border border-subtle bg-canvas p-0.5 font-mono text-[11px]">
                {(["7D", "30D", "ALL"] as TxRange[]).map((range) => (
                  <button key={range} type="button" className={cn("cursor-pointer rounded-md px-2.5 py-1", os.txRange === range && !os.txDateStart ? "bg-elevated font-semibold text-accent-orange" : "text-[#64748b] hover:text-white")} onClick={() => { os.setTxRange(range); os.setTxDateStart(""); os.setTxDateEnd("") }}>
                    {range === "ALL" ? "All" : range}
                  </button>
                ))}
              </div>
              <div className="relative shrink-0">
                <div className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-canvas hover:border-strong">
                  <button type="button" className="inline-flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 font-mono text-[11px] text-[#94a3b8] hover:text-white" onClick={() => setPickerOpen((v) => !v)}>
                    <svg className="h-3.5 w-3.5 shrink-0 text-accent-orange" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
                    <span className="whitespace-nowrap tabular-nums">{os.txDateStart ? (os.txDateEnd ? `${os.txDateStart} → ${os.txDateEnd}` : os.txDateStart) : "Pick date"}</span>
                  </button>
                  {os.txDateStart ? <button type="button" className="cursor-pointer pr-2 pl-0.5 font-mono text-xs text-[#94a3b8] hover:text-accent-red" aria-label="Clear date filter" onClick={() => { os.setTxDateStart(""); os.setTxDateEnd("") }}>✕</button> : null}
                </div>
                {pickerOpen ? (
                  <div role="dialog" aria-label="Select Transaction Date or Range" className="absolute right-0 z-40 mt-2 w-[276px] space-y-2.5 rounded-xl border border-strong bg-surface p-3 shadow-2xl">
                    <div className="flex items-center justify-between gap-1 border-b border-subtle pb-2 font-mono text-xs">
                      <button type="button" aria-label="Previous Month" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2 py-1" onClick={() => { const d = new Date(pickerYear, pickerMonth - 1, 1); setPickerYear(d.getFullYear()); setPickerMonth(d.getMonth()) }}>‹</button>
                      <span className="font-semibold text-white">{formatMonthYear(pickerYear, pickerMonth)}</span>
                      <button type="button" aria-label="Next Month" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2 py-1" onClick={() => { const d = new Date(pickerYear, pickerMonth + 1, 1); setPickerYear(d.getFullYear()); setPickerMonth(d.getMonth()) }}>›</button>
                    </div>
                    <div className="rounded-md border border-subtle bg-canvas px-2 py-1 text-center font-mono text-[10px] text-[#94a3b8]">Select 1 date or 2 dates for a range</div>
                    <div className="grid grid-cols-7 gap-1 text-center font-mono text-[10px] tracking-wider text-[#64748b] uppercase">{["Su","Mo","Tu","We","Th","Fr","Sa"].map((d) => <div key={d}>{d}</div>)}</div>
                    <div className="grid grid-cols-7 gap-1 font-mono text-[11px]">
                      {cells.map((day, i) => {
                        if (!day) return <div key={`e${i}`} />
                        const iso = toIsoDate(new Date(pickerYear, pickerMonth, day))
                        const has = os.transactions.some((tx) => tx.date === iso)
                        const selected = iso === os.txDateStart || iso === os.txDateEnd
                        return (
                          <button key={iso} type="button" className={cn("h-8 rounded-md", selected ? "bg-accent-orange text-[#13151a]" : has ? "text-accent-blue" : "text-[#94a3b8] hover:bg-elevated")} onClick={() => pickDate(iso)}>{day}</button>
                        )
                      })}
                    </div>
                    <div className="flex items-center justify-between border-t border-subtle pt-2 font-mono text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-[10px] text-[#64748b]"><span className="h-1.5 w-1.5 rounded-full bg-accent-blue" />Has entries</span>
                      <div className="flex items-center gap-1.5">
                        <button type="button" className="cursor-pointer rounded-md border border-subtle bg-elevated px-2 py-0.5 text-accent-orange" onClick={() => pickDate(os.todayISO)}>Today</button>
                        <button type="button" className="cursor-pointer rounded-md border border-subtle bg-canvas px-2 py-0.5 text-[#94a3b8]" onClick={() => { os.setTxDateStart(""); os.setTxDateEnd(""); setPickerOpen(false) }}>Clear</button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
            <div className="relative w-full sm:w-56">
              <svg className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748b]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
              <input
                type="search"
                aria-label="Search transactions"
                placeholder="Search description or category..."
                value={os.txSearch}
                onChange={(e) => os.setTxSearch(e.target.value)}
                className="w-full rounded-lg border border-subtle bg-canvas py-1.5 pr-3 pl-8 text-xs text-white placeholder-[#64748b] focus:border-strong focus:outline-none"
              />
            </div>
          </div>
          {os.txReturnContext ? (
            <button type="button" className="order-2 inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-strong bg-elevated px-2.5 py-1.5 font-mono text-xs text-accent-orange lg:order-3" onClick={() => { os.resetTxFilters(); navigate("/dashboard") }}>
              Back to Dashboard
            </button>
          ) : null}
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex shrink-0 rounded-lg border border-subtle bg-canvas p-0.5 text-[11px] font-medium">
              {(["All", "Expense", "Income"] as TxFlow[]).map((flow) => (
                <button key={flow} type="button" className={cn("cursor-pointer rounded-md px-2.5 py-1", os.txFlow === flow ? "bg-elevated font-semibold text-white" : "text-[#94a3b8] hover:text-white")} onClick={() => os.setTxFlow(flow)}>{flow}</button>
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-3 font-mono text-xs text-[#64748b]">
              <span>Showing <strong className="text-white">{filtered.length}</strong> entries</span>
              <span className={cn("font-semibold tabular-nums", net >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdDec(net)}</span>
            </div>
          </div>
          <div role="group" aria-label="Filter by category" className="grid w-full grid-cols-6 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
            {TX_CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat}
                type="button"
                title={cat}
                aria-label={cat}
                className={cn("flex h-9 w-9 items-center justify-center rounded-lg border", os.txCategory === cat ? "border-strong bg-elevated text-white" : "border-subtle bg-canvas text-[#94a3b8] hover:text-white")}
                onClick={() => os.setTxCategory(cat)}
              >
                {cat === "All" ? <span className="font-mono text-[10px]">All</span> : <CategoryIcon name={cat} className="h-4 w-4" />}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="space-y-3 rounded-xl border border-subtle bg-canvas py-12 text-center">
            <div className="font-mono text-xs text-[#94a3b8]">No transactions match your current date, search, or category filter.</div>
            <button type="button" className="cursor-pointer rounded-lg border border-strong bg-elevated px-3.5 py-1.5 text-xs font-medium text-white" onClick={os.resetTxFilters}>Reset filters</button>
          </div>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {grouped.map(([date, rows]) => (
                <div key={date} className="space-y-1.5">
                  <div className="font-mono text-[11px] text-[#64748b]">{date}</div>
                  {rows.map((tx) => (
                    <button key={tx.id} type="button" className="flex w-full items-center justify-between rounded-xl border border-subtle bg-canvas p-3 text-left" onClick={() => os.setTxDrawerId(tx.id)}>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-white">{tx.description}</div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#64748b]">{tx.category} · {tx.source}</div>
                      </div>
                      <span className={cn("font-mono text-xs font-semibold tabular-nums", tx.amount < 0 ? "text-accent-red" : "text-accent-green")}>{formatSignedHkdDec(tx.amount)}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left">
                <tbody className="divide-y divide-subtle/60 text-xs">
                  {grouped.map(([date, rows]) => (
                    <FragmentGroup key={date} date={date} rows={rows} onOpen={(tx) => os.setTxDrawerId(tx.id)} onEdit={(tx) => os.setTxModal({ id: tx.id, flow: tx.amount < 0 ? "expense" : "income", date: tx.date, amount: String(Math.abs(tx.amount)), description: tx.description, category: tx.category, status: tx.status, source: tx.source })} onDelete={(id) => os.setDeleteTxId(id)} />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {os.txModal ? (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => os.setTxModal(null)}>
          <div className="saas-card max-h-[90vh] w-full max-w-md overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <div>
                <h3 className="text-sm font-semibold text-white">{os.txModal.id ? "Edit Transaction" : "Add Transaction"}</h3>
                <p className="mt-0.5 font-mono text-[11px] text-[#64748b]">{os.txModal.id ?? "new"}</p>
              </div>
              <button type="button" className="cursor-pointer font-mono text-[#94a3b8] hover:text-white" onClick={() => os.setTxModal(null)}>✕</button>
            </div>
            <form className="mt-4 space-y-3 text-xs" onSubmit={(e) => { e.preventDefault(); saveTx() }}>
              <div>
                <label className="mb-1 block font-medium text-[#94a3b8]">Type</label>
                <div className="grid grid-cols-2 rounded-lg border border-subtle bg-canvas p-0.5 font-mono text-[11px]">
                  <button type="button" className={cn("cursor-pointer rounded-md py-1.5", os.txModal.flow === "expense" ? "border border-accent-red/40 bg-accent-red/20 font-semibold text-accent-red" : "text-[#64748b]")} onClick={() => os.setTxModal({ ...os.txModal!, flow: "expense" })}>Expense (-)</button>
                  <button type="button" className={cn("cursor-pointer rounded-md py-1.5", os.txModal.flow === "income" ? "border border-accent-green/40 bg-accent-green/20 font-semibold text-accent-green" : "text-[#64748b]")} onClick={() => os.setTxModal({ ...os.txModal!, flow: "income" })}>Income (+)</button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block font-medium text-[#94a3b8]">Date<input required value={os.txModal.date} onChange={(e) => os.setTxModal({ ...os.txModal!, date: e.target.value })} type="date" className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
                <label className="block font-medium text-[#94a3b8]">Amount (HK$)<input required value={os.txModal.amount} onChange={(e) => os.setTxModal({ ...os.txModal!, amount: e.target.value })} type="number" step="0.01" min="0.01" className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
              </div>
              <label className="block font-medium text-[#94a3b8]">Description<input required value={os.txModal.description} onChange={(e) => os.setTxModal({ ...os.txModal!, description: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-white focus:border-strong focus:outline-none" /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block font-medium text-[#94a3b8]">Category
                  <select value={os.txModal.category} onChange={(e) => os.setTxModal({ ...os.txModal!, category: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-white focus:outline-none">
                    {TX_CATEGORY_FILTERS.filter((c) => c !== "All").map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label className="block font-medium text-[#94a3b8]">Source<input value={os.txModal.source} onChange={(e) => os.setTxModal({ ...os.txModal!, source: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-white focus:outline-none" /></label>
              </div>
              <div className="flex justify-end gap-2 border-t border-subtle pt-2">
                <button type="button" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-[#94a3b8]" onClick={() => os.setTxModal(null)}>Cancel</button>
                <button type="submit" className="cursor-pointer rounded-lg bg-accent-orange px-3.5 py-1.5 font-semibold text-[#13151a]">{os.txModal.id ? "Update Transaction" : "Add Transaction"}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {os.deleteTxId ? (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => os.setDeleteTxId(null)}>
          <div className="saas-card w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-white">Delete Transaction</h3>
            <p className="mt-2 text-xs text-[#94a3b8]">This preview-only action removes the sample row from the current session.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-xs text-[#94a3b8]" onClick={() => os.setDeleteTxId(null)}>Cancel</button>
              <button type="button" className="rounded-lg bg-accent-red px-3 py-1.5 text-xs font-semibold text-[#13151a]" onClick={() => { os.setTransactions((prev) => prev.filter((tx) => tx.id !== os.deleteTxId)); os.setDeleteTxId(null); os.toast("Transaction Deleted", "Removed from preview session", "badge-red") }}>Delete</button>
            </div>
          </div>
        </div>
      ) : null}

      {drawerTx ? (
        <>
          <div className="modal-backdrop fixed inset-0 z-40" onClick={() => os.setTxDrawerId(null)} />
          <aside className="fixed top-0 right-0 z-50 flex h-screen w-full max-w-md flex-col justify-between border-l border-subtle bg-chrome p-5">
            <div className="space-y-4 overflow-y-auto">
              <div className="flex items-start justify-between gap-3 border-b border-subtle pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded badge-green px-2 py-0.5 font-mono text-[10px]">{drawerTx.status}</span>
                    <span className={cn("rounded px-2 py-0.5 font-mono text-[10px]", categoryMeta(drawerTx.category).badge)}>{drawerTx.category}</span>
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-white">{drawerTx.description}</h3>
                  <p className="mt-0.5 font-mono text-[11px] text-[#64748b]">{drawerTx.id}</p>
                </div>
                <button type="button" className="cursor-pointer px-1.5 py-0.5 font-mono text-[#94a3b8]" onClick={() => os.setTxDrawerId(null)}>✕</button>
              </div>
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-subtle bg-surface p-3">
                  <div className="font-mono text-[10px] text-[#64748b] uppercase">Amount</div>
                  <div className={cn("mt-0.5 font-mono text-sm font-bold tabular-nums", drawerTx.amount < 0 ? "text-accent-red" : "text-accent-green")}>{formatSignedHkdDec(drawerTx.amount)}</div>
                </div>
                <div className="rounded-xl border border-subtle bg-surface p-3">
                  <div className="font-mono text-[10px] text-[#64748b] uppercase">Date</div>
                  <div className="mt-1 font-mono text-xs font-semibold text-white">{drawerTx.date}</div>
                </div>
                <div className="rounded-xl border border-subtle bg-surface p-3">
                  <div className="font-mono text-[10px] text-[#64748b] uppercase">Account</div>
                  <div className="mt-1 truncate font-mono text-xs font-semibold text-white">{drawerTx.source}</div>
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#94a3b8]">JSON Record Payload</span>
                  <button type="button" className="cursor-pointer rounded-md border border-strong bg-elevated px-2.5 py-1 font-mono text-[10px] text-white" onClick={() => { void navigator.clipboard.writeText(JSON.stringify(drawerTx, null, 2)); os.toast("JSON Copied", "Transaction record copied to clipboard", "badge-blue") }}>Copy JSON</button>
                </div>
                <pre className="overflow-x-auto rounded-xl border border-subtle bg-[#0e1014] p-3.5 font-mono text-[11px] leading-relaxed text-[#e2e8f0]">{JSON.stringify(drawerTx, null, 2)}</pre>
              </div>
            </div>
            <button type="button" className="mt-4 w-full cursor-pointer rounded-lg border border-subtle bg-surface py-2.5 text-xs font-medium text-white" onClick={() => os.setTxDrawerId(null)}>Close Drawer</button>
          </aside>
        </>
      ) : null}
    </main>
  )
}

function FragmentGroup({ date, rows, onOpen, onEdit, onDelete }: { date: string; rows: Transaction[]; onOpen: (tx: Transaction) => void; onEdit: (tx: Transaction) => void; onDelete: (id: string) => void }) {
  const label = parseIsoDate(date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Hong_Kong" })
  return (
    <>
      <tr className="bg-canvas/60">
        <td colSpan={5} className="px-3 py-2 font-mono text-[11px] font-semibold tracking-wide text-[#94a3b8] uppercase">{label}</td>
      </tr>
      {rows.map((tx) => (
        <tr key={tx.id} className="ledger-row cursor-pointer hover:bg-elevated/40" style={{ ["--row-accent" as string]: categoryMeta(tx.category).color }} onClick={() => onOpen(tx)}>
          <td className="py-2.5 pl-3">
            <div className="font-medium text-white">{tx.description}</div>
            <div className="font-mono text-[10px] text-[#64748b]">{tx.source}</div>
          </td>
          <td className="px-3"><span className={cn("rounded px-2 py-0.5 font-mono text-[10px]", categoryMeta(tx.category).badge)}>{tx.category}</span></td>
          <td className="px-3 font-mono text-[#94a3b8]">{tx.date}</td>
          <td className={cn("px-3 text-right font-mono font-semibold tabular-nums", tx.amount < 0 ? "text-accent-red" : "text-accent-green")}>{formatSignedHkdDec(tx.amount)}</td>
          <td className="pr-3 text-right" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="mr-2 text-[11px] text-accent-blue hover:underline" onClick={() => onEdit(tx)}>Edit</button>
            <button type="button" className="text-[11px] text-accent-red hover:underline" onClick={() => onDelete(tx.id)}>Delete</button>
          </td>
        </tr>
      ))}
    </>
  )
}