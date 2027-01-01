import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router"
import { ChevronDown, FilterX } from "lucide-react"
import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { CycleToggle } from "@/components/os/CycleToggle.tsx"
import { FilterDropdown } from "@/components/os/FilterDropdown.tsx"
import { PendingConfirmationsCard } from "@/components/os/PendingConfirmationsCard.tsx"
import { planNewTransactionsCashEffects } from "@/os/cash-pools.ts"
import { CategoryIcon } from "@/os/BrandMark.tsx"
import { formatMonthYear, formatSignedHkdDec, formatTimeHm, parseIsoDate, toIsoDate } from "@/os/format.ts"
import { canonicalCategory, categoryFromLedger, categoryMeta, filterTransactions, isExcludedKpiCategory, nextTxId, resolveTransactionStatus } from "@/os/logic.ts"
import { canonicalPaymentMethod, paymentMethodOptions } from "@/os/payment-methods.ts"
import { useOs } from "@/os/store.tsx"
import { useTransactionActions } from "@/os/use-transaction-actions.ts"
import type { PendingConfirmation } from "@/os/pending-confirmations.ts"
import { TX_PAGE_SIZE, TX_WINDOW_DAYS, groupDayRowsWithTransportFold, sliceTransactionPage, sliceTransactionWindow, type TransportDayGroup } from "@/os/tx-list.ts"
import type { Transaction } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

function expenseStatusBadge(status: string) {
  const key = status.trim().toLowerCase()
  if (key === "paid") return { label: "Paid", cls: "badge-green" }
  if (key === "pending") return { label: "Pending", cls: "badge-amber" }
  return null
}

function TxSourceStatus({ tx, sourceClass }: { tx: Transaction; sourceClass: string }) {
  const badge = tx.amount > 0 ? null : expenseStatusBadge(tx.status)
  const timeLabel = formatTimeHm(tx.createdAt)
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      {timeLabel ? (
        <>
          <span className={cn("shrink-0 tabular-nums", sourceClass)}>{timeLabel}</span>
          <span className={sourceClass}>·</span>
        </>
      ) : null}
      <span className={cn("truncate", sourceClass)}>{tx.source}</span>
      {badge ? (
        <span className={cn("shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold", badge.cls)}>{badge.label}</span>
      ) : null}
    </div>
  )
}

function TransportGroupSubtitle({ group, sourceClass }: { group: TransportDayGroup; sourceClass: string }) {
  const srcLabel = group.sources.join(", ")
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <span className={cn("shrink-0 tabular-nums", sourceClass)}>{group.rows.length} rides</span>
      {srcLabel ? (
        <>
          <span className={sourceClass}>·</span>
          <span className={cn("truncate", sourceClass)}>{srcLabel}</span>
        </>
      ) : null}
      {group.pendingCount > 0 ? (
        <span className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold badge-amber">
          {group.pendingCount === group.rows.length ? "Pending" : `${group.pendingCount} Pending`}
        </span>
      ) : (
        <span className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold badge-green">Paid</span>
      )}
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
  const { openEdit, copyTx, deleteTx } = useTransactionActions()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerMonth, setPickerMonth] = useState(() => parseIsoDate(os.todayISO).getMonth())
  const [pickerYear, setPickerYear] = useState(() => parseIsoDate(os.todayISO).getFullYear())
  const [pickerHoverIso, setPickerHoverIso] = useState("")
  const [armedMobileDeleteId, setArmedMobileDeleteId] = useState<string | null>(null)
  const pickerRef = useRef<HTMLDivElement>(null)
  const filterKey = [os.txFlow, os.txStatus, os.txPaymentMethod, os.txSearch, os.txCategory, os.txDateStart, os.txDateEnd].join("\0")
  const [paging, setPaging] = useState({ key: filterKey, count: TX_PAGE_SIZE, windowDays: TX_WINDOW_DAYS })
  if (paging.key !== filterKey) setPaging({ key: filterKey, count: TX_PAGE_SIZE, windowDays: TX_WINDOW_DAYS })
  const visibleCount = paging.key === filterKey ? paging.count : TX_PAGE_SIZE
  const windowDays = paging.key === filterKey ? paging.windowDays : TX_WINDOW_DAYS
  const useRollingWindow = !os.txDateStart && !os.txSearch.trim() && os.txCategory === "All"
  const autoExpandTransport =
    canonicalCategory(os.txCategory) === "Transport" || Boolean(os.txSearch.trim())
  const [transportToggleState, setTransportToggleState] = useState<{
    key: string
    overrides: Record<string, boolean>
  }>({ key: filterKey, overrides: {} })
  const transportOverrides =
    transportToggleState.key === filterKey ? transportToggleState.overrides : {}
  const isTransportExpanded = useCallback(
    (date: string) => transportOverrides[date] ?? autoExpandTransport,
    [transportOverrides, autoExpandTransport]
  )
  const toggleTransportGroup = useCallback(
    (date: string) => {
      setTransportToggleState((prev) => {
        const current = prev.key === filterKey ? prev.overrides : {}
        const expanded = current[date] ?? autoExpandTransport
        return { key: filterKey, overrides: { ...current, [date]: !expanded } }
      })
    },
    [filterKey, autoExpandTransport]
  )
  const sentinelRef = useRef<HTMLDivElement>(null)
  const baseScoped = useMemo(
    () =>
      filterTransactions(os.transactions, {
        flow: os.txFlow,
        status: os.txStatus,
        paymentMethod: os.txPaymentMethod,
        search: os.txSearch,
        category: "All",
        dateStart: os.txDateStart,
        dateEnd: os.txDateEnd,
      }),
    [os.transactions, os.txFlow, os.txStatus, os.txPaymentMethod, os.txSearch, os.txDateStart, os.txDateEnd]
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
  const paymentFilterMethods = useMemo(
    () => paymentMethodOptions(undefined, os.creditCards),
    [os.creditCards]
  )
  const hasActiveFilters =
    os.txFlow !== "All" ||
    os.txStatus !== "All" ||
    os.txPaymentMethod !== "All" ||
    os.txCategory !== "All" ||
    Boolean(os.txSearch.trim() || os.txDateStart || os.txDateEnd)
  const windowSlice = useMemo(
    () => (useRollingWindow ? sliceTransactionWindow(filtered, os.todayISO, windowDays) : null),
    [filtered, os.todayISO, useRollingWindow, windowDays]
  )
  const visibleRows = useMemo(
    () => (windowSlice ? windowSlice.rows : sliceTransactionPage(filtered, visibleCount)),
    [filtered, visibleCount, windowSlice]
  )
  const grouped = groupByDate(visibleRows)
  const net = useMemo(
    () => (useRollingWindow ? visibleRows : filtered).reduce((s, tx) => s + tx.amount, 0),
    [filtered, useRollingWindow, visibleRows]
  )
  const shown = visibleRows.length
  const hasMore = windowSlice ? windowSlice.hasOlder : shown < filtered.length
  const loadMore = useCallback(() => {
    setPaging((prev) => {
      const count = prev.key === filterKey ? prev.count : TX_PAGE_SIZE
      const days = prev.key === filterKey ? prev.windowDays : TX_WINDOW_DAYS
      if (useRollingWindow) {
        return { key: filterKey, count, windowDays: days + TX_WINDOW_DAYS }
      }
      return { key: filterKey, count: Math.min(filtered.length, count + TX_PAGE_SIZE), windowDays: days }
    })
  }, [filterKey, filtered.length, useRollingWindow])
  const observerKey = useRollingWindow ? windowDays : shown

  useEffect(() => {
    if (!hasMore || shown === 0) return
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
  }, [hasMore, loadMore, shown, observerKey])
  useEffect(() => {
    if (!armedMobileDeleteId) return
    const timer = window.setTimeout(() => setArmedMobileDeleteId(null), 3000)
    return () => window.clearTimeout(timer)
  }, [armedMobileDeleteId])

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

  function editPendingItem(item: PendingConfirmation) {
    if (!os.ensureEditable()) return
    const flow = item.amount > 0 ? "income" : "expense"
    const source = canonicalPaymentMethod(item.source)
    os.setTxModal({
      id: null,
      flow,
      date: item.date,
      amount: item.amount === 0 ? "" : String(Math.abs(item.amount)),
      description: item.description,
      category: categoryFromLedger(item.category, flow, item.description),
      status: resolveTransactionStatus({
        flow,
        source,
        creditCards: os.creditCards,
      }),
      source,
      pendingKey: item.key,
      pendingCreatedAt: item.createdAt,
    })
  }

  function confirmPendingBatch(itemsToConfirm: readonly PendingConfirmation[]) {
    if (!itemsToConfirm.length || !os.ensureEditable()) return
    let running = [...os.transactions]
    const createdTxs: Transaction[] = []
    for (const item of itemsToConfirm) {
      const flow = item.amount < 0 ? "expense" : "income"
      const source = canonicalPaymentMethod(item.source)
      const nextCategory = categoryFromLedger(item.category, flow, item.description)
      const status = resolveTransactionStatus({
        flow,
        source,
        creditCards: os.creditCards,
      })
      const id = nextTxId(running)
      const tx: Transaction = {
        id,
        date: item.date,
        amount: item.amount,
        description: item.description,
        category: nextCategory,
        status,
        source,
        createdAt: item.createdAt ?? new Date().toISOString(),
        excludeFromChart: isExcludedKpiCategory(nextCategory),
      }
      createdTxs.push(tx)
      running = [tx, ...running]
    }
    const plan = planNewTransactionsCashEffects({
      incomingTxs: createdTxs,
      existingTransactions: os.transactions,
      cashAccounts: os.cashAccounts,
      creditCards: os.creditCards,
      octopusConfig: os.octopusConfig,
    })
    if (!plan.ok) {
      os.toast("Insufficient Real Cash", plan.error, "badge-red")
      return
    }
    const keys = itemsToConfirm.map((item) => item.key)
    const pending = os.setTransactions((prev) => [...createdTxs, ...plan.extraTxs, ...prev], {
      extraCashDeltas: plan.extraCashDeltas,
      adjustCardTxIds: plan.extraTxs.map((tx) => tx.id),
    })
    os.resolvePendingKeys(keys, "confirmed")
    os.afterPersist(pending, () => {
      const single = itemsToConfirm.length === 1 ? itemsToConfirm[0] : null
      const suffix = plan.notes.length ? ` · ${plan.notes.join(" · ")}` : ""
      os.recordAction(
        single ? "Transaction Confirmed" : `${itemsToConfirm.length} Transactions Confirmed`,
        `${single ? `${single.description} (${formatSignedHkdDec(single.amount)})` : "Added to ledger"}${suffix}`,
        "badge-green",
        {
          type: "pending-confirm",
          txs: createdTxs,
          pendingKeys: keys,
          ...(plan.extraTxs.length ? { extraTxs: plan.extraTxs } : {}),
          ...(plan.extraCashDeltas ? { extraCashDeltas: plan.extraCashDeltas } : {}),
        }
      )
    })
  }

  function dismissPendingItem(item: PendingConfirmation) {
    if (!os.ensureEditable()) return
    os.resolvePendingKeys([item.key], "dismissed")
    os.recordAction("Draft Dismissed", item.description, "badge-amber", {
      type: "pending-dismiss",
      pendingKeys: [item.key],
    })
  }

  useEffect(() => {
    if (!pickerOpen) return
    function onPointerDown(event: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setPickerOpen(false)
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPickerOpen(false)
    }
    document.addEventListener("mousedown", onPointerDown)
    window.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      window.removeEventListener("keydown", onKey)
    }
  }, [pickerOpen])

  const first = new Date(pickerYear, pickerMonth, 1)
  const pad = first.getDay()
  const dim = new Date(pickerYear, pickerMonth + 1, 0).getDate()
  const cells: (number | null)[] = [...Array(pad).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)]

  return (
    <main className="mx-auto w-full max-w-[1540px] flex-1 space-y-5 p-3.5 pb-24 sm:p-6 lg:pb-6">
      <PageTitle />
      <PendingConfirmationsCard
        items={os.pendingConfirmations}
        onConfirmBatch={confirmPendingBatch}
        onEdit={editPendingItem}
        onDismiss={dismissPendingItem}
        onRefresh={os.supabaseEnabled ? () => void os.refreshPendingInbox() : undefined}
        refreshing={os.refreshingPending}
      />
      <section className="init-reveal saas-card card-tone-blue space-y-4 p-4 sm:p-5" style={{ animationDelay: "0.05s" }}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-3.5 sm:pb-4">
          <div className="order-1 flex min-w-0 items-center gap-2">
            <h2 className="truncate text-base font-semibold text-ink">Transactions</h2>
            {useRollingWindow ? (
              <span className="shrink-0 rounded-md border border-subtle bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-secondary tabular-nums">
                Last {windowDays}d
              </span>
            ) : null}
          </div>
          <div className="order-2 flex items-center gap-2 sm:ml-auto">
              <div ref={pickerRef} className="relative shrink-0">
                <div className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-canvas hover:border-strong">
                  <button type="button" className="inline-flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 font-mono text-[11px] text-ink-secondary hover:text-ink" onClick={() => setPickerOpen((v) => !v)}>
                    <svg className="h-3.5 w-3.5 shrink-0 text-accent-orange" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
                    <span className="whitespace-nowrap tabular-nums">{os.txDateStart ? (os.txDateEnd ? `${os.txDateStart} → ${os.txDateEnd}` : os.txDateStart) : "Pick date"}</span>
                  </button>
                  {os.txDateStart ? <button type="button" className="cursor-pointer pr-2 pl-0.5 font-mono text-xs text-ink-secondary hover:text-accent-red" aria-label="Clear date filter" onClick={() => { os.setTxDateStart(""); os.setTxDateEnd("") }}>✕</button> : null}
                </div>
                {pickerOpen ? (
                  <div role="dialog" aria-label="Select Transaction Date or Range" className="absolute right-0 z-40 mt-2 w-[276px] space-y-2.5 rounded-xl border border-strong bg-surface p-3 shadow-2xl">
                    <div className="flex items-center justify-between gap-1 border-b border-subtle pb-2 font-mono text-xs">
                      <button type="button" aria-label="Previous Month" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2 py-1 text-ink" onClick={() => { const d = new Date(pickerYear, pickerMonth - 1, 1); setPickerYear(d.getFullYear()); setPickerMonth(d.getMonth()) }}>‹</button>
                      <span className="font-semibold text-ink">{formatMonthYear(pickerYear, pickerMonth)}</span>
                      <button type="button" aria-label="Next Month" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2 py-1 text-ink" onClick={() => { const d = new Date(pickerYear, pickerMonth + 1, 1); setPickerYear(d.getFullYear()); setPickerMonth(d.getMonth()) }}>›</button>
                    </div>
                    <div className="rounded-md border border-subtle bg-canvas px-2 py-1 text-center font-mono text-[10px] text-ink-secondary">
                      {os.txDateStart && os.txDateEnd
                        ? `Selected: ${os.txDateStart} → ${os.txDateEnd}`
                        : os.txDateStart
                          ? `From ${os.txDateStart} · pick end date`
                          : "Select 1 date or 2 dates for a range"}
                    </div>
                    <div className="grid grid-cols-7 text-center font-mono text-[10px] tracking-wider text-ink-subtle uppercase">{["Su","Mo","Tu","We","Th","Fr","Sa"].map((d) => <div key={d}>{d}</div>)}</div>
                    <div className="grid grid-cols-7 gap-y-1 font-mono text-[11px]" onMouseLeave={() => setPickerHoverIso("")}>
                      {cells.map((day, i) => {
                        if (!day) return <div key={`e${i}`} />
                        const iso = toIsoDate(new Date(pickerYear, pickerMonth, day))
                        const has = os.transactions.some((tx) => tx.date === iso)
                        const hasRange = Boolean(os.txDateStart && os.txDateEnd)
                        const isHoverPreview = Boolean(os.txDateStart && !os.txDateEnd && pickerHoverIso && pickerHoverIso !== os.txDateStart)
                        const rangeStart = hasRange
                          ? os.txDateStart
                          : isHoverPreview
                            ? (pickerHoverIso < os.txDateStart ? pickerHoverIso : os.txDateStart)
                            : os.txDateStart
                        const rangeEnd = hasRange
                          ? os.txDateEnd
                          : isHoverPreview
                            ? (pickerHoverIso < os.txDateStart ? os.txDateStart : pickerHoverIso)
                            : os.txDateStart
                        const hasSpan = Boolean(rangeStart && rangeEnd && rangeStart !== rangeEnd)
                        const isStart = Boolean(rangeStart && iso === rangeStart)
                        const isEnd = Boolean(rangeEnd && iso === rangeEnd)
                        const isBetween = Boolean(hasSpan && iso > rangeStart && iso < rangeEnd)
                        const col = i % 7
                        return (
                          <button
                            key={iso}
                            type="button"
                            data-selected={iso === os.txDateStart || iso === os.txDateEnd ? "true" : undefined}
                            data-in-range={isBetween ? "true" : undefined}
                            onMouseEnter={() => {
                              if (os.txDateStart && !os.txDateEnd) setPickerHoverIso(iso)
                            }}
                            className={cn(
                              "h-8 cursor-pointer transition-colors",
                              hasSpan
                                ? isStart
                                  ? "btn-premium-cta rounded-l-md font-semibold"
                                  : isEnd
                                    ? isHoverPreview && pickerHoverIso === iso
                                      ? "rounded-r-md border border-accent-orange/70 bg-accent-orange/25 font-semibold text-ink"
                                      : "btn-premium-cta rounded-r-md font-semibold"
                                    : isBetween
                                      ? cn(
                                          "bg-accent-orange/18 font-medium text-accent-orange hover:bg-accent-orange/28",
                                          col === 0 && "rounded-l-md",
                                          col === 6 && "rounded-r-md"
                                        )
                                      : cn("rounded-md", has ? "text-accent-blue hover:bg-elevated" : "text-ink-secondary hover:bg-elevated")
                                : isStart
                                  ? "btn-premium-cta rounded-md font-semibold"
                                  : cn("rounded-md", has ? "text-accent-blue hover:bg-elevated" : "text-ink-secondary hover:bg-elevated")
                            )}
                            onClick={() => {
                              setPickerHoverIso("")
                              pickDate(iso)
                            }}
                          >
                            {day}
                          </button>
                        )
                      })}
                    </div>
                    <div className="flex items-center justify-between border-t border-subtle pt-2 font-mono text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-[10px] text-ink-subtle"><span className="h-1.5 w-1.5 rounded-full bg-accent-blue" />Has entries</span>
                      <div className="flex items-center gap-1.5">
                        <button type="button" className="cursor-pointer rounded-md border border-subtle bg-elevated px-2 py-0.5 text-accent-orange" onClick={() => pickDate(os.todayISO)}>Today</button>
                        <button type="button" className="cursor-pointer rounded-md border border-subtle bg-canvas px-2 py-0.5 text-ink-secondary" onClick={() => { os.setTxDateStart(""); os.setTxDateEnd(""); setPickerOpen(false) }}>Clear</button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
          </div>
          {os.txReturnContext ? (
            <button type="button" className="order-2 inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-strong bg-elevated px-2.5 py-1.5 font-mono text-xs text-accent-orange lg:order-3" onClick={() => { os.prepareReturnToDashboard(); os.resetTxFilters(); navigate("/dashboard") }}>
              Back to Dashboard
            </button>
          ) : null}
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <CycleToggle
                value={os.txFlow}
                options={[
                  { value: "All", label: "All" },
                  { value: "Expense", label: "Expense", toneClass: "font-semibold text-accent-red" },
                  { value: "Income", label: "Income", toneClass: "font-semibold text-accent-green" },
                ]}
                ariaLabel="Filter by flow"
                onChange={os.setTxFlow}
              />
              <CycleToggle
                value={os.txStatus}
                options={[
                  { value: "All", label: "All" },
                  { value: "Pending", label: "Pending", toneClass: "font-semibold text-accent-amber" },
                  { value: "Paid", label: "Paid", toneClass: "font-semibold text-accent-green" },
                ]}
                ariaLabel="Filter by status"
                onChange={os.setTxStatus}
              />
              <FilterDropdown
                value={os.txPaymentMethod}
                options={[
                  { value: "All", label: "All Methods" },
                  ...paymentFilterMethods.map((method) => ({ value: method, label: method })),
                ]}
                ariaLabel="Filter by payment method"
                onChange={os.setTxPaymentMethod}
              />
              <button
                type="button"
                aria-label="Clear all filters"
                title={hasActiveFilters ? "Clear all filters" : "No active filters"}
                disabled={!hasActiveFilters}
                onClick={os.resetTxFilters}
                className={cn(
                  "inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                  hasActiveFilters
                    ? "border-accent-orange/40 bg-elevated text-accent-orange hover:border-accent-orange/70"
                    : "border-subtle bg-canvas text-ink-subtle"
                )}
              >
                <FilterX className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex shrink-0 items-center gap-3 font-mono text-xs text-ink-subtle">
              <span>
                Showing <strong className="text-ink">{shown}</strong>
                {hasMore || (!useRollingWindow && filtered.length > TX_PAGE_SIZE) ? (
                  <> of <strong className="text-ink">{filtered.length}</strong></>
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
                      ? `${meta.badge} scale-[1.03] shadow-sm ring-1 ring-ink/75 sm:scale-105`
                      : count > 0
                        ? "border border-subtle bg-canvas hover:border-strong hover:bg-elevated"
                        : "border border-subtle/50 bg-canvas/50 opacity-45 hover:bg-elevated/70 hover:opacity-90"
                  )}
                  onClick={() => {
                    const nextCategory = os.txCategory === cat ? "All" : cat
                    os.setTxCategory(nextCategory)
                    if (nextCategory !== "All" && (os.txDateStart || os.txDateEnd)) {
                      os.setTxDateStart("")
                      os.setTxDateEnd("")
                    }
                  }}
                >
                  <CategoryIcon name={cat} className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                </button>
              )
            })}
          </div>
          <div className="relative w-full sm:max-w-sm">
            <svg className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            <input
              type="search"
              aria-label="Search transactions"
              placeholder="Search description or category..."
              value={os.txSearch}
              onChange={(e) => {
                const nextSearch = e.target.value
                os.setTxSearch(nextSearch)
                if (nextSearch.trim() && (os.txDateStart || os.txDateEnd)) {
                  os.setTxDateStart("")
                  os.setTxDateEnd("")
                }
              }}
              className="w-full rounded-lg border border-subtle bg-canvas py-1.5 pr-3 pl-8 text-[11px] text-ink placeholder-ink-subtle placeholder:text-[11px] focus:border-strong focus:outline-none"
            />
          </div>
        </div>

        {shown === 0 ? (
          <div className="space-y-3 rounded-xl border border-subtle bg-canvas py-12 text-center">
            <div className="font-mono text-xs text-ink-secondary">
              {useRollingWindow && hasMore
                ? `No transactions in the last ${windowDays} days.`
                : "No transactions match your current date, search, or category filter."}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {useRollingWindow && hasMore ? (
                <button
                  type="button"
                  className="cursor-pointer rounded-lg border border-strong bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink hover:border-accent-orange/60"
                  onClick={loadMore}
                >
                  Load {TX_WINDOW_DAYS} more days
                </button>
              ) : null}
              {hasActiveFilters ? (
                <button type="button" className="cursor-pointer rounded-lg border border-strong bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink" onClick={os.resetTxFilters}>Reset filters</button>
              ) : null}
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {grouped.map(([date, rows]) => {
                const netAmt = rows.reduce((sum, tx) => sum + tx.amount, 0)
                const entries = groupDayRowsWithTransportFold(date, rows)
                const transportExpanded = isTransportExpanded(date)
                return (
                  <div key={date} className="overflow-hidden rounded-xl border border-subtle bg-canvas">
                    <div className="flex items-center justify-between gap-2 border-b border-subtle bg-surface/80 px-3 py-2 font-mono text-[11px]">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-semibold text-ink">{formatDayHeader(date)}</span>
                        <span className="shrink-0 rounded border border-subtle bg-elevated px-1.5 py-0.2 text-ink-secondary">{rows.length}</span>
                      </div>
                      <span className={cn("shrink-0 font-semibold tabular-nums", netAmt < 0 ? "text-accent-red" : "text-accent-green")}>{formatSignedHkdDec(netAmt)}</span>
                    </div>
                    <div className="divide-y divide-subtle/60">
                      {entries.map((entry) => {
                        if (entry.kind === "transport-group") {
                          const meta = categoryMeta("Transport")
                          return (
                            <div key={entry.id}>
                              <button
                                type="button"
                                aria-expanded={transportExpanded}
                                aria-label={`Toggle Transport group for ${date}`}
                                className="flex w-full cursor-pointer items-start gap-2.5 bg-surface/25 p-3 text-left hover:bg-elevated/40 active:bg-elevated/60"
                                onClick={() => toggleTransportGroup(date)}
                              >
                                <span title="Transport" className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", meta.badge)}>
                                  <CategoryIcon name="Transport" className="h-4 w-4" />
                                </span>
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex min-w-0 items-center gap-1.5">
                                      <span className="truncate text-[13px] leading-snug font-medium text-ink">Transport</span>
                                      <span className="shrink-0 rounded border border-subtle bg-elevated px-1.5 py-0.2 font-mono text-[10px] text-ink-secondary tabular-nums">{entry.rows.length}</span>
                                    </div>
                                    <ChevronDown className={cn("h-4 w-4 shrink-0 text-ink-subtle transition-transform duration-150", transportExpanded && "rotate-180 text-ink")} />
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <TransportGroupSubtitle group={entry} sourceClass="font-mono text-[11px] text-ink-subtle" />
                                    <span className="whitespace-nowrap font-mono text-xs font-semibold text-accent-red tabular-nums">{formatSignedHkdDec(entry.total)}</span>
                                  </div>
                                </div>
                              </button>
                              {transportExpanded ? (
                                <div className="divide-y divide-subtle/50 border-t border-subtle/50 bg-surface/35 pl-3">
                                  {entry.rows.map((tx) => (
                                    <MobileTxRow
                                      key={tx.id}
                                      tx={tx}
                                      nested
                                      armedDeleteId={armedMobileDeleteId}
                                      onArmDelete={setArmedMobileDeleteId}
                                      onEdit={openEdit}
                                      onDelete={deleteTx}
                                      onCopy={copyTx}
                                    />
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          )
                        }
                        return (
                          <MobileTxRow
                            key={entry.tx.id}
                            tx={entry.tx}
                            armedDeleteId={armedMobileDeleteId}
                            onArmDelete={setArmedMobileDeleteId}
                            onEdit={openEdit}
                            onDelete={deleteTx}
                            onCopy={copyTx}
                          />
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
                    <FragmentGroup
                      key={date}
                      date={date}
                      rows={rows}
                      transportExpanded={isTransportExpanded(date)}
                      onToggleTransport={() => toggleTransportGroup(date)}
                      onEdit={openEdit}
                      onDelete={deleteTx}
                      onCopy={copyTx}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            {hasMore ? (
              <div ref={sentinelRef} className="flex justify-center pt-1 pb-2">
                <button
                  type="button"
                  className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3.5 py-1.5 font-mono text-[11px] text-ink-secondary hover:border-strong hover:text-ink"
                  onClick={loadMore}
                >
                  {useRollingWindow ? `Load ${TX_WINDOW_DAYS} more days` : "Load more"}
                </button>
              </div>
            ) : (useRollingWindow ? windowDays > TX_WINDOW_DAYS && shown > 0 : filtered.length > TX_PAGE_SIZE) ? (
              <div className="pt-1 pb-1 text-center font-mono text-[11px] text-ink-subtle">
                All {shown} entries loaded
              </div>
            ) : null}
          </>
        )}
      </section>
    </main>
  )
}

function formatDayHeader(iso: string) {
  const dt = parseIsoDate(iso)
  const wk = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dt.getDay()]
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][dt.getMonth()]
  return `${wk}, ${mon} ${dt.getDate()}, ${dt.getFullYear()}`
}

function CopyIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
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

function MobileTxRow({
  tx,
  nested = false,
  armedDeleteId,
  onArmDelete,
  onEdit,
  onDelete,
  onCopy,
}: {
  tx: Transaction
  nested?: boolean
  armedDeleteId: string | null
  onArmDelete: (id: string | null) => void
  onEdit: (tx: Transaction) => void
  onDelete: (id: string) => void
  onCopy: (tx: Transaction) => void
}) {
  const meta = categoryMeta(tx.category)
  return (
    <div
      className={cn(
        "flex cursor-pointer items-start gap-2.5 p-3 hover:bg-elevated/40 active:bg-elevated/60",
        nested && "border-l-2 border-accent-cyan/40"
      )}
      onClick={() => onEdit(tx)}
    >
      <span title={tx.category} className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", meta.badge)}>
        <CategoryIcon name={tx.category} className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="text-[13px] leading-snug font-medium break-words text-ink">{tx.description}</div>
          <div className="-mt-0.5 -mr-1 flex shrink-0 items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
            {armedDeleteId === tx.id ? (
              <button
                type="button"
                aria-label={`Confirm delete ${tx.description}`}
                className="badge-red cursor-pointer rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold"
                onClick={() => {
                  onArmDelete(null)
                  onDelete(tx.id)
                }}
              >
                Delete?
              </button>
            ) : (
              <button
                type="button"
                title="Delete transaction"
                aria-label="Delete transaction"
                className="btn-del-tx cursor-pointer rounded-lg p-1 text-ink-muted hover:text-accent-red"
                onClick={() => onArmDelete(tx.id)}
              >
                <TrashIcon />
              </button>
            )}
            <button type="button" title="Copy transaction to today" aria-label="Copy transaction to today" className="btn-copy-tx cursor-pointer rounded-lg p-1 text-ink-muted hover:text-accent-blue" onClick={() => onCopy(tx)}>
              <CopyIcon />
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <TxSourceStatus tx={tx} sourceClass="font-mono text-[11px] text-ink-subtle" />
          <span className={cn("whitespace-nowrap font-mono text-xs font-semibold tabular-nums", tx.amount < 0 ? "text-accent-red" : "text-accent-green")}>{formatSignedHkdDec(tx.amount)}</span>
        </div>
      </div>
    </div>
  )
}

function DesktopTxRow({
  tx,
  nested = false,
  onEdit,
  onDelete,
  onCopy,
}: {
  tx: Transaction
  nested?: boolean
  onEdit: (tx: Transaction) => void
  onDelete: (id: string) => void
  onCopy: (tx: Transaction) => void
}) {
  const meta = categoryMeta(tx.category)
  return (
    <tr
      className={cn("ledger-row cursor-pointer hover:bg-elevated/60", nested && "bg-surface/25")}
      style={{ ["--row-accent" as string]: meta.color }}
      onClick={() => onEdit(tx)}
    >
      <td className={cn("w-12 py-3 pr-2", nested ? "border-l-2 border-accent-cyan/40 pl-6" : "pl-3")}>
        <span title={tx.category} className={cn("inline-flex h-8 w-8 items-center justify-center rounded-lg", meta.badge)}>
          <CategoryIcon name={tx.category} className="h-4 w-4" />
        </span>
      </td>
      <td className="px-2 py-3">
        <div className="font-medium text-ink">{tx.description}</div>
        <div className="mt-0.5">
          <TxSourceStatus tx={tx} sourceClass="font-mono text-[10px] text-ink-subtle" />
        </div>
      </td>
      <td className={cn("px-3 py-3 text-right font-mono font-semibold whitespace-nowrap tabular-nums", tx.amount < 0 ? "text-accent-red" : "text-accent-green")}>{formatSignedHkdDec(tx.amount)}</td>
      <td className="w-20 py-3 pr-3 pl-2 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
        <div className="inline-flex items-center justify-end gap-0.5">
          <button type="button" title="Delete transaction" aria-label="Delete transaction" className="btn-del-tx cursor-pointer rounded-lg p-1.5 text-ink-subtle transition-colors hover:bg-elevated hover:text-accent-red" onClick={() => onDelete(tx.id)}>
            <TrashIcon />
          </button>
          <button type="button" title="Copy transaction to today" aria-label="Copy transaction to today" className="btn-copy-tx cursor-pointer rounded-lg p-1.5 text-ink-subtle transition-colors hover:bg-elevated hover:text-accent-blue" onClick={() => onCopy(tx)}>
            <CopyIcon />
          </button>
        </div>
      </td>
    </tr>
  )
}

function FragmentGroup({
  date,
  rows,
  transportExpanded,
  onToggleTransport,
  onEdit,
  onDelete,
  onCopy,
}: {
  date: string
  rows: Transaction[]
  transportExpanded: boolean
  onToggleTransport: () => void
  onEdit: (tx: Transaction) => void
  onDelete: (id: string) => void
  onCopy: (tx: Transaction) => void
}) {
  const netAmt = rows.reduce((sum, tx) => sum + tx.amount, 0)
  const entries = groupDayRowsWithTransportFold(date, rows)
  const transportMeta = categoryMeta("Transport")
  return (
    <>
      <tr className="bg-canvas/85">
        <td colSpan={4} className="px-3 py-2">
          <div className="flex items-center justify-between font-mono text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-ink">{formatDayHeader(date)}</span>
              <span className="rounded border border-subtle bg-elevated px-1.5 py-0.2 text-ink-secondary">{rows.length} {rows.length === 1 ? "item" : "items"}</span>
            </div>
            <span className={cn("font-semibold tabular-nums", netAmt < 0 ? "text-accent-red" : "text-accent-green")}>{formatSignedHkdDec(netAmt)}</span>
          </div>
        </td>
      </tr>
      {entries.map((entry) => {
        if (entry.kind === "transport-group") {
          return (
            <Fragment key={entry.id}>
              <tr
                className="ledger-row cursor-pointer bg-surface/25 hover:bg-elevated/60"
                style={{ ["--row-accent" as string]: transportMeta.color }}
                onClick={onToggleTransport}
              >
                <td className="w-12 py-3 pr-2 pl-3">
                  <span title="Transport" className={cn("inline-flex h-8 w-8 items-center justify-center rounded-lg", transportMeta.badge)}>
                    <CategoryIcon name="Transport" className="h-4 w-4" />
                  </span>
                </td>
                <td className="px-2 py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ink">Transport</span>
                    <span className="rounded border border-subtle bg-elevated px-1.5 py-0.2 font-mono text-[10px] text-ink-secondary tabular-nums">{entry.rows.length}</span>
                  </div>
                  <div className="mt-0.5">
                    <TransportGroupSubtitle group={entry} sourceClass="font-mono text-[10px] text-ink-subtle" />
                  </div>
                </td>
                <td className="px-3 py-3 text-right font-mono font-semibold whitespace-nowrap text-accent-red tabular-nums">
                  {formatSignedHkdDec(entry.total)}
                </td>
                <td className="w-20 py-3 pr-3 pl-2 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-expanded={transportExpanded}
                    aria-label={`Toggle Transport group for ${date}`}
                    title={transportExpanded ? "Collapse Transport rides" : "Expand Transport rides"}
                    className="inline-flex cursor-pointer items-center justify-center rounded-lg p-1.5 text-ink-subtle transition-colors hover:bg-elevated hover:text-ink"
                    onClick={onToggleTransport}
                  >
                    <ChevronDown className={cn("h-4 w-4 transition-transform duration-150", transportExpanded && "rotate-180 text-ink")} />
                  </button>
                </td>
              </tr>
              {transportExpanded
                ? entry.rows.map((tx) => (
                    <DesktopTxRow key={tx.id} tx={tx} nested onEdit={onEdit} onDelete={onDelete} onCopy={onCopy} />
                  ))
                : null}
            </Fragment>
          )
        }
        return <DesktopTxRow key={entry.tx.id} tx={entry.tx} onEdit={onEdit} onDelete={onDelete} onCopy={onCopy} />
      })}
    </>
  )
}