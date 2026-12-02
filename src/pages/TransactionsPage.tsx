import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router"
import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { CategoryIcon } from "@/os/BrandMark.tsx"
import { formatMonthYear, formatSignedHkdDec, parseIsoDate, toIsoDate } from "@/os/format.ts"
import { canonicalCategory, categoryFromLedger, categoryMeta, filterTransactions, nextTxId } from "@/os/logic.ts"
import { canonicalPaymentMethod, paymentMethodOptions } from "@/os/payment-methods.ts"
import { useOs } from "@/os/store.tsx"
import { TX_PAGE_SIZE, sliceTransactionPage } from "@/os/tx-list.ts"
import type { Transaction, TxFlow, TxRange } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

function highlightJson(obj: unknown) {
  return JSON.stringify(obj, null, 2).replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g,
    (match) => {
      let cls = "text-accent-orange"
      if (/^"/.test(match)) cls = /:$/.test(match) ? "text-accent-blue" : "text-accent-green"
      else if (/true|false/.test(match)) cls = "text-accent-purple"
      else if (/null/.test(match)) cls = "text-[#64748b]"
      return `<span class="${cls}">${match}</span>`
    }
  )
}

function expenseStatusBadge(status: string) {
  const key = status.trim().toLowerCase()
  if (key === "paid") return { label: "Paid", cls: "badge-green" }
  if (key === "pending") return { label: "Pending", cls: "badge-amber" }
  return null
}

function TxSourceStatus({ tx, sourceClass }: { tx: Transaction; sourceClass: string }) {
  const badge = tx.amount > 0 ? null : expenseStatusBadge(tx.status)
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <span className={cn("truncate", sourceClass)}>{tx.source}</span>
      {badge ? (
        <span className={cn("shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold", badge.cls)}>{badge.label}</span>
      ) : null}
    </div>
  )
}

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
  const filterKey = [os.txRange, os.txFlow, os.txSearch, os.txCategory, os.txDateStart, os.txDateEnd].join("\0")
  const [paging, setPaging] = useState({ key: filterKey, count: TX_PAGE_SIZE })
  if (paging.key !== filterKey) setPaging({ key: filterKey, count: TX_PAGE_SIZE })
  const visibleCount = paging.key === filterKey ? paging.count : TX_PAGE_SIZE
  const sentinelRef = useRef<HTMLDivElement>(null)
  const baseScoped = useMemo(
    () =>
      filterTransactions(os.transactions, {
        todayISO: os.todayISO,
        range: os.txRange,
        flow: os.txFlow,
        search: os.txSearch,
        category: "All",
        dateStart: os.txDateStart,
        dateEnd: os.txDateEnd,
      }),
    [os.transactions, os.todayISO, os.txRange, os.txFlow, os.txSearch, os.txDateStart, os.txDateEnd]
  )
  const filtered = useMemo(
    () =>
      os.txCategory === "All"
        ? baseScoped
        : baseScoped.filter((tx) => canonicalCategory(tx.category) === canonicalCategory(os.txCategory)),
    [baseScoped, os.txCategory]
  )
  const catNames = useMemo(() => {
    const names: string[] = []
    for (const cat of os.expenseCategories) {
      if (!names.includes(cat.categoryKey)) names.push(cat.categoryKey)
    }
    for (const extra of ["Salary", "IBKR Deposit", "IBKR Withdrawal", "Loan"]) {
      if (!names.includes(extra)) names.push(extra)
    }
    for (const tx of os.transactions) {
      const key = canonicalCategory(tx.category)
      if (key && !names.includes(key)) names.push(key)
    }
    return names
  }, [os.expenseCategories, os.transactions])
  const catCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const tx of baseScoped) {
      const key = canonicalCategory(tx.category)
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return map
  }, [baseScoped])
  const methodOptions = useMemo(
    () => paymentMethodOptions(os.txModal?.source),
    [os.txModal?.source]
  )
  const visibleRows = useMemo(
    () => sliceTransactionPage(filtered, visibleCount),
    [filtered, visibleCount]
  )
  const grouped = groupByDate(visibleRows)
  const net = filtered.reduce((s, tx) => s + tx.amount, 0)
  const shown = visibleRows.length
  const hasMore = shown < filtered.length
  const loadMore = useCallback(() => {
    setPaging((prev) => {
      const count = prev.key === filterKey ? prev.count : TX_PAGE_SIZE
      return { key: filterKey, count: Math.min(filtered.length, count + TX_PAGE_SIZE) }
    })
  }, [filterKey, filtered.length])

  useEffect(() => {
    if (!hasMore) return
    const node = sentinelRef.current
    if (!node || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore()
      },
      { root: null, rootMargin: "240px 0px", threshold: 0 }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, loadMore, shown])
  const drawerTx = os.transactions.find((tx) => tx.id === os.txDrawerId) ?? null
  const drawerShown = drawerTx
  const drawerStatus = drawerShown && drawerShown.amount > 0 ? null : drawerShown ? expenseStatusBadge(drawerShown.status) : null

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
    if (!draft || !os.ensureEditable()) return
    const amount = Math.abs(Number(draft.amount) || 0)
    if (!amount || !draft.description.trim()) return
    const signed = draft.flow === "income" ? amount : -amount
    const status = draft.flow === "income" ? "Settled" : draft.status === "Paid" ? "Paid" : "Pending"
    const source = canonicalPaymentMethod(draft.source)
    if (draft.id) {
      const previous = os.transactions.find((tx) => tx.id === draft.id)
      if (!previous) return
      const snapshot = { ...previous }
      const sourceChanged = canonicalPaymentMethod(previous.source) !== source
      const pending = os.setTransactions((prev) =>
        prev.map((tx) =>
          tx.id === draft.id
            ? {
                ...tx,
                date: draft.date,
                amount: signed,
                description: draft.description,
                category: categoryFromLedger(draft.category, draft.flow, draft.description),
                status,
                source,
                accountId: sourceChanged ? null : tx.accountId,
              }
            : tx
        )
      )
      os.afterPersist(pending, () => {
        os.toast("Transaction Updated", draft.description, "badge-blue", () => {
          os.setTransactions((prev) => prev.map((tx) => (tx.id === snapshot.id ? snapshot : tx)))
        })
        os.setTxModal(null)
      })
      return
    }
    const createdId = nextTxId(os.transactions)
    const pending = os.setTransactions((prev) => [
      { id: createdId, date: draft.date, amount: signed, description: draft.description, category: categoryFromLedger(draft.category, draft.flow, draft.description), status, source },
      ...prev,
    ])
    os.afterPersist(pending, () => {
      os.toast(
        "Transaction Added",
        `${draft.description} (${formatSignedHkdDec(signed)})`,
        signed > 0 ? "badge-green" : "badge-orange",
        () => os.setTransactions((prev) => prev.filter((tx) => tx.id !== createdId))
      )
      os.setTxModal(null)
    })
  }

  function openEdit(tx: Transaction) {
    os.setTxModal({
      id: tx.id,
      flow: tx.amount < 0 ? "expense" : "income",
      date: tx.date,
      amount: String(Math.abs(tx.amount)),
      description: tx.description,
      category: categoryFromLedger(tx.category, tx.amount > 0 ? "income" : "expense", tx.description),
      status: tx.amount > 0 ? "Settled" : tx.status === "Pending" ? "Pending" : "Paid",
      source: canonicalPaymentMethod(tx.source),
    })
  }

  function deleteTx(id: string) {
    if (!os.ensureEditable()) return
    const index = os.transactions.findIndex((tx) => tx.id === id)
    const removed = index >= 0 ? os.transactions[index] : undefined
    if (!removed) return
    const pending = os.setTransactions((prev) => prev.filter((tx) => tx.id !== id))
    if (os.txDrawerId === id) os.setTxDrawerId(null)
    os.afterPersist(pending, () => {
      os.toast("Transaction Deleted", removed.description, "badge-red", () => {
        os.setTransactions((prev) => {
          if (prev.some((tx) => tx.id === removed.id)) return prev
          const next = [...prev]
          next.splice(Math.min(index, next.length), 0, removed)
          return next
        })
      })
    })
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPickerOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const first = new Date(pickerYear, pickerMonth, 1)
  const pad = first.getDay()
  const dim = new Date(pickerYear, pickerMonth + 1, 0).getDate()
  const cells: (number | null)[] = [...Array(pad).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)]

  return (
    <main className="mx-auto w-full max-w-[1540px] flex-1 space-y-5 p-3.5 pb-24 sm:p-6 lg:pb-6">
      <PageTitle />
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
              <span>
                Showing <strong className="text-white">{shown}</strong>
                {filtered.length > TX_PAGE_SIZE ? (
                  <> of <strong className="text-white">{filtered.length}</strong></>
                ) : null}{" "}
                entries
              </span>
              <span className={cn("font-semibold tabular-nums", net >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdDec(net)}</span>
            </div>
          </div>
          <div role="group" aria-label="Filter by category" className="grid w-full grid-cols-6 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            {catNames.map((cat) => {
              const meta = categoryMeta(cat)
              const count = catCounts.get(cat) ?? 0
              const selected = os.txCategory === cat
              const tip = `${cat}${count > 0 ? ` (${count})` : ""}${selected ? " · Click again to show all" : ""}`
              return (
                <button
                  key={cat}
                  type="button"
                  title={tip}
                  aria-label={cat}
                  aria-pressed={selected}
                  style={{ color: meta.color }}
                  className={cn(
                    "tx-cat-icon-btn flex h-9 w-full cursor-pointer items-center justify-center rounded-lg transition-all sm:h-8 sm:w-8",
                    selected
                      ? `${meta.badge} scale-[1.03] shadow-sm ring-1 ring-white/75 sm:scale-105`
                      : count > 0
                        ? "border border-subtle bg-canvas hover:border-strong hover:bg-elevated"
                        : "border border-subtle/50 bg-canvas/50 opacity-45 hover:bg-elevated/70 hover:opacity-90"
                  )}
                  onClick={() => os.setTxCategory(os.txCategory === cat ? "All" : cat)}
                >
                  <CategoryIcon name={cat} className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                </button>
              )
            })}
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
              {grouped.map(([date, rows]) => {
                const netAmt = rows.reduce((sum, tx) => sum + tx.amount, 0)
                return (
                  <div key={date} className="overflow-hidden rounded-xl border border-subtle bg-canvas">
                    <div className="flex items-center justify-between gap-2 border-b border-subtle bg-surface/80 px-3 py-2 font-mono text-[11px]">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-semibold text-white">{formatDayHeader(date)}</span>
                        <span className="shrink-0 rounded border border-subtle bg-elevated px-1.5 py-0.2 text-[#94a3b8]">{rows.length}</span>
                      </div>
                      <span className={cn("shrink-0 font-semibold tabular-nums", netAmt < 0 ? "text-accent-red" : "text-accent-green")}>{formatSignedHkdDec(netAmt)}</span>
                    </div>
                    <div className="divide-y divide-subtle/60">
                      {rows.map((tx) => {
                        const meta = categoryMeta(tx.category)
                        return (
                          <div
                            key={tx.id}
                            className="flex cursor-pointer items-start gap-2.5 p-3 hover:bg-elevated/40 active:bg-elevated/60"
                            onClick={() => openEdit(tx)}
                          >
                            <span title={tx.category} className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", meta.badge)}>
                              <CategoryIcon name={tx.category} className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-[13px] leading-snug font-medium break-words text-white">{tx.description}</div>
                                <button type="button" title="Delete transaction" aria-label="Delete transaction" className="btn-del-tx -mt-0.5 -mr-1 shrink-0 cursor-pointer rounded-lg p-1 text-[#64748b] hover:text-accent-red" onClick={(e) => { e.stopPropagation(); deleteTx(tx.id) }}>
                                  <TrashIcon />
                                </button>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <TxSourceStatus tx={tx} sourceClass="font-mono text-[11px] text-[#64748b]" />
                                <span className={cn("whitespace-nowrap font-mono text-xs font-semibold tabular-nums", tx.amount < 0 ? "text-accent-red" : "text-accent-green")}>{formatSignedHkdDec(tx.amount)}</span>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left">
                <tbody className="text-xs">
                  {grouped.map(([date, rows]) => (
                    <FragmentGroup key={date} date={date} rows={rows} onEdit={openEdit} onDelete={deleteTx} />
                  ))}
                </tbody>
              </table>
            </div>
            {hasMore ? (
              <div ref={sentinelRef} className="flex justify-center pt-1 pb-2">
                <button
                  type="button"
                  className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3.5 py-1.5 font-mono text-[11px] text-[#94a3b8] hover:border-strong hover:text-white"
                  onClick={loadMore}
                >
                  Load more
                </button>
              </div>
            ) : filtered.length > TX_PAGE_SIZE ? (
              <div className="pt-1 pb-1 text-center font-mono text-[11px] text-[#64748b]">
                All {filtered.length} entries loaded
              </div>
            ) : null}
          </>
        )}
      </section>

      {os.txModal ? (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => os.setTxModal(null)}>
          <div className="saas-card max-h-[90vh] w-full max-w-md overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <div>
                <h3 className="text-sm font-semibold text-white">{os.txModal.id ? "Edit Transaction" : "Add Transaction"}</h3>
                <p className="mt-0.5 font-mono text-[11px] text-[#64748b]">{os.txModal.id ?? "New Entry"}</p>
              </div>
              <button type="button" className="cursor-pointer font-mono text-[#94a3b8] hover:text-white" onClick={() => os.setTxModal(null)}>✕</button>
            </div>
            <form className="mt-4 space-y-3 text-xs" onSubmit={(e) => { e.preventDefault(); saveTx() }}>
              <div>
                <label className="mb-1 block font-medium text-[#94a3b8]">Type</label>
                <div className="grid grid-cols-2 rounded-lg border border-subtle bg-canvas p-0.5 font-mono text-[11px]">
                  <button type="button" className={cn("cursor-pointer rounded-md border py-1.5 transition-colors", os.txModal.flow === "expense" ? "border-accent-red/40 bg-accent-red/20 font-semibold text-accent-red" : "border-transparent text-[#64748b] hover:text-white")} onClick={() => os.setTxModal({ ...os.txModal!, flow: "expense", status: os.txModal!.status === "Paid" ? "Paid" : "Pending" })}>Expense (-)</button>
                  <button type="button" className={cn("cursor-pointer rounded-md border py-1.5 transition-colors", os.txModal.flow === "income" ? "border-accent-green/40 bg-accent-green/20 font-semibold text-accent-green" : "border-transparent text-[#64748b] hover:text-white")} onClick={() => os.setTxModal({ ...os.txModal!, flow: "income", status: "Settled" })}>Income (+)</button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="mb-1 block font-medium text-[#94a3b8]">Date<input required value={os.txModal.date} onChange={(e) => os.setTxModal({ ...os.txModal!, date: e.target.value })} type="date" className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none" /></label>
                <label className="mb-1 block font-medium text-[#94a3b8]">Amount (HK$)<input required placeholder="0.00" value={os.txModal.amount} onChange={(e) => os.setTxModal({ ...os.txModal!, amount: e.target.value })} type="number" step="0.01" min="0.01" className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white placeholder-[#64748b] focus:border-strong focus:outline-none" /></label>
              </div>
              <label className="mb-1 block font-medium text-[#94a3b8]">Description<input required placeholder="e.g., Specialty Coffee or Salary" value={os.txModal.description} onChange={(e) => os.setTxModal({ ...os.txModal!, description: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-white placeholder-[#64748b] focus:border-strong focus:outline-none" /></label>
              <div className={cn("grid gap-3", os.txModal.flow === "expense" ? "grid-cols-2" : "grid-cols-1")}>
                <label className="mb-1 block font-medium text-[#94a3b8]">Category
                  <select value={os.txModal.category} onChange={(e) => os.setTxModal({ ...os.txModal!, category: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-white focus:border-strong focus:outline-none">
                    {["Food", "Home", "Travel", "Card Collecting", "Transport", "Entertainment", "Bills", "Gambling", "Tax", "Others", "Salary", "IBKR Deposit", "IBKR Withdrawal", "Loan"].map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                {os.txModal.flow === "expense" ? (
                  <label className="mb-1 block font-medium text-[#94a3b8]">Status
                    <select value={os.txModal.status === "Paid" ? "Paid" : "Pending"} onChange={(e) => os.setTxModal({ ...os.txModal!, status: e.target.value })} className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-white focus:border-strong focus:outline-none">
                      <option value="Paid">Paid</option>
                      <option value="Pending">Pending</option>
                    </select>
                  </label>
                ) : null}
              </div>
              <label className="mb-1 block font-medium text-[#94a3b8]">Payment Method
                <select
                  required
                  value={os.txModal.source}
                  onChange={(e) => os.setTxModal({ ...os.txModal!, source: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-white focus:border-strong focus:outline-none"
                >
                  {!os.txModal.source ? (
                    <option value="" disabled>
                      Select a payment method
                    </option>
                  ) : null}
                  {methodOptions.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center justify-between gap-2 border-t border-subtle pt-2">
                {os.txModal.id ? (
                  <button type="button" className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg badge-red px-3 py-1.5 font-semibold hover:opacity-90" onClick={() => {
                    const id = os.txModal?.id
                    if (!id) return
                    os.setTxModal(null)
                    deleteTx(id)
                  }}>
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
                    <span>Delete</span>
                  </button>
                ) : <span />}
                <div className="ml-auto flex items-center gap-2">
                  <button type="button" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-[#94a3b8] hover:text-white" onClick={() => os.setTxModal(null)}>Cancel</button>
                  <button type="submit" className="cursor-pointer rounded-lg bg-accent-orange px-3.5 py-1.5 font-semibold text-[#13151a] hover:bg-[#eda772]">{os.txModal.id ? "Save Changes" : "Add Transaction"}</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <div className={cn("modal-backdrop fixed inset-0 z-40", drawerTx ? "" : "hidden")} onClick={() => os.setTxDrawerId(null)} />
      <aside className={cn("fixed top-0 right-0 z-50 flex h-screen w-full max-w-md translate-x-full flex-col justify-between border-l border-subtle bg-chrome p-5 transition-transform duration-200", drawerTx && "translate-x-0")}>
        {drawerShown ? (
          <>
            <div className="space-y-4 overflow-y-auto">
              <div className="flex items-start justify-between gap-3 border-b border-subtle pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    {drawerStatus ? <span className={cn("rounded px-2 py-0.5 font-mono text-[10px]", drawerStatus.cls)}>{drawerStatus.label}</span> : null}
                    <span className={cn("rounded px-2 py-0.5 font-mono text-[10px]", categoryMeta(drawerShown.category).badge)}>{drawerShown.category}</span>
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-white">{drawerShown.description}</h3>
                  <p className="mt-0.5 font-mono text-[11px] text-[#64748b]">{drawerShown.id}</p>
                </div>
                <button type="button" className="cursor-pointer px-1.5 py-0.5 font-mono text-[#94a3b8] hover:text-white" onClick={() => os.setTxDrawerId(null)}>✕</button>
              </div>
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-subtle bg-surface p-3">
                  <div className="font-mono text-[10px] text-[#64748b] uppercase">Amount</div>
                  <div className={cn("mt-0.5 font-mono text-sm font-bold tabular-nums", drawerShown.amount < 0 ? "text-accent-red" : "text-accent-green")}>
                    {formatSignedHkdDec(drawerShown.amount)}
                  </div>
                </div>
                <div className="rounded-xl border border-subtle bg-surface p-3">
                  <div className="font-mono text-[10px] text-[#64748b] uppercase">Date</div>
                  <div className="mt-1 font-mono text-xs font-semibold text-white">{drawerShown.date}</div>
                </div>
                <div className="rounded-xl border border-subtle bg-surface p-3">
                  <div className="font-mono text-[10px] text-[#64748b] uppercase">Payment Method</div>
                  <div className="mt-1 truncate font-mono text-xs font-semibold text-white">{drawerShown.source}</div>
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#94a3b8]">JSON Record Payload</span>
                  <button type="button" className="cursor-pointer rounded-md border border-strong bg-elevated px-2.5 py-1 font-mono text-[10px] text-white hover:bg-[#2c3140]" onClick={() => { void navigator.clipboard.writeText(JSON.stringify(drawerShown, null, 2)); os.toast("JSON Copied", "Transaction record copied to clipboard", "badge-blue") }}>Copy JSON</button>
                </div>
                <pre className="overflow-x-auto rounded-xl border border-subtle bg-[#0e1014] p-3.5 font-mono text-[11px] leading-relaxed" dangerouslySetInnerHTML={{ __html: highlightJson(drawerShown) }} />
              </div>
            </div>
            <button type="button" className="mt-4 w-full cursor-pointer rounded-lg border border-subtle bg-surface py-2.5 text-xs font-medium text-white hover:bg-elevated" onClick={() => os.setTxDrawerId(null)}>Close Drawer</button>
          </>
        ) : null}
      </aside>
    </main>
  )
}

function formatDayHeader(iso: string) {
  const dt = parseIsoDate(iso)
  const wk = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dt.getDay()]
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][dt.getMonth()]
  return `${wk}, ${mon} ${dt.getDate()}, ${dt.getFullYear()}`
}

function TrashIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  )
}

function FragmentGroup({ date, rows, onEdit, onDelete }: { date: string; rows: Transaction[]; onEdit: (tx: Transaction) => void; onDelete: (id: string) => void }) {
  const netAmt = rows.reduce((sum, tx) => sum + tx.amount, 0)
  return (
    <>
      <tr className="bg-canvas/85">
        <td colSpan={4} className="px-3 py-2">
          <div className="flex items-center justify-between font-mono text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-white">{formatDayHeader(date)}</span>
              <span className="rounded border border-subtle bg-elevated px-1.5 py-0.2 text-[#94a3b8]">{rows.length} {rows.length === 1 ? "item" : "items"}</span>
            </div>
            <span className={cn("font-semibold tabular-nums", netAmt < 0 ? "text-accent-red" : "text-accent-green")}>{formatSignedHkdDec(netAmt)}</span>
          </div>
        </td>
      </tr>
      {rows.map((tx) => {
        const meta = categoryMeta(tx.category)
        return (
          <tr key={tx.id} className="ledger-row cursor-pointer hover:bg-elevated/60" style={{ ["--row-accent" as string]: meta.color }} onClick={() => onEdit(tx)}>
            <td className="w-12 py-3 pr-2 pl-3">
              <span title={tx.category} className={cn("inline-flex h-8 w-8 items-center justify-center rounded-lg", meta.badge)}>
                <CategoryIcon name={tx.category} className="h-4 w-4" />
              </span>
            </td>
            <td className="px-2 py-3">
              <div className="font-medium text-white">{tx.description}</div>
              <div className="mt-0.5">
                <TxSourceStatus tx={tx} sourceClass="font-mono text-[10px] text-[#64748b]" />
              </div>
            </td>
            <td className={cn("px-3 py-3 text-right font-mono font-semibold whitespace-nowrap tabular-nums", tx.amount < 0 ? "text-accent-red" : "text-accent-green")}>{formatSignedHkdDec(tx.amount)}</td>
            <td className="w-12 py-3 pr-3 pl-2 text-right" onClick={(e) => e.stopPropagation()}>
              <button type="button" title="Delete transaction" aria-label="Delete transaction" className="btn-del-tx cursor-pointer rounded-lg p-1.5 text-[#64748b] transition-colors hover:bg-elevated hover:text-accent-red" onClick={() => onDelete(tx.id)}>
                <TrashIcon />
              </button>
            </td>
          </tr>
        )
      })}
    </>
  )
}