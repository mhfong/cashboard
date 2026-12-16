import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router"
import { ChevronDown, FilterX } from "lucide-react"
import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { CycleToggle } from "@/components/os/CycleToggle.tsx"
import { FilterDropdown } from "@/components/os/FilterDropdown.tsx"
import { PendingConfirmationsCard } from "@/components/os/PendingConfirmationsCard.tsx"
import { TransactionModal } from "@/components/os/TransactionModal.tsx"
import { useBackdropClose } from "@/lib/use-backdrop-close.ts"
import { evaluateAmountFormula } from "@/os/amount-formula.ts"
import {
  planEditTransactionCashEffects,
  planNewTransactionsCashEffects,
} from "@/os/cash-pools.ts"
import { CategoryIcon } from "@/os/BrandMark.tsx"
import { formatMonthYear, formatSignedHkdDec, formatTimeHm, parseIsoDate, toIsoDate } from "@/os/format.ts"
import { canonicalCategory, categoryFromLedger, categoryMeta, filterTransactions, isExcludedKpiCategory, nextTxId, resolveTransactionStatus } from "@/os/logic.ts"
import { canonicalPaymentMethod, paymentMethodOptions } from "@/os/payment-methods.ts"
import { useOs } from "@/os/store.tsx"
import type { PendingConfirmation } from "@/os/pending-confirmations.ts"
import { TX_PAGE_SIZE, groupDayRowsWithTransportFold, sliceTransactionPage, type TransportDayGroup } from "@/os/tx-list.ts"
import type { Transaction } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

function highlightJson(obj: unknown) {
  return escapeHtml(JSON.stringify(obj, null, 2)).replace(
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
  const drawerBackdrop = useBackdropClose(() => os.setTxDrawerId(null))
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerMonth, setPickerMonth] = useState(10)
  const [pickerYear, setPickerYear] = useState(2026)
  const [pickerHoverIso, setPickerHoverIso] = useState("")
  const pickerRef = useRef<HTMLDivElement>(null)
  const filterKey = [os.txRange, os.txFlow, os.txStatus, os.txPaymentMethod, os.txSearch, os.txCategory, os.txDateStart, os.txDateEnd].join("\0")
  const [paging, setPaging] = useState({ key: filterKey, count: TX_PAGE_SIZE })
  if (paging.key !== filterKey) setPaging({ key: filterKey, count: TX_PAGE_SIZE })
  const visibleCount = paging.key === filterKey ? paging.count : TX_PAGE_SIZE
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
        todayISO: os.todayISO,
        range: os.txRange,
        flow: os.txFlow,
        status: os.txStatus,
        paymentMethod: os.txPaymentMethod,
        search: os.txSearch,
        category: "All",
        dateStart: os.txDateStart,
        dateEnd: os.txDateEnd,
      }),
    [os.transactions, os.todayISO, os.txRange, os.txFlow, os.txStatus, os.txPaymentMethod, os.txSearch, os.txDateStart, os.txDateEnd]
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
    os.txRange !== "MTD" ||
    os.txFlow !== "All" ||
    os.txStatus !== "All" ||
    os.txPaymentMethod !== "All" ||
    os.txCategory !== "All" ||
    Boolean(os.txSearch.trim() || os.txDateStart || os.txDateEnd)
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
    const evaluated = evaluateAmountFormula(draft.amount)
    const amount = evaluated !== null && evaluated > 0 ? evaluated : 0
    if (!amount || !draft.description.trim()) return
    const signed = draft.flow === "income" ? amount : -amount
    const source = canonicalPaymentMethod(draft.source)
    if (draft.id) {
      const previous = os.transactions.find((tx) => tx.id === draft.id)
      if (!previous) return
      const snapshot = { ...previous }
      const sourceChanged = canonicalPaymentMethod(previous.source) !== source
      const nextCategory = categoryFromLedger(draft.category, draft.flow, draft.description)
      const status = resolveTransactionStatus({
        flow: draft.flow,
        source,
        creditCards: os.creditCards,
        previous,
      })
      const updatedTx: Transaction = {
        ...snapshot,
        date: draft.date,
        amount: signed,
        description: draft.description,
        category: nextCategory,
        status,
        source,
        excludeFromChart: Boolean(snapshot.excludeFromChart) || isExcludedKpiCategory(nextCategory),
        accountId: sourceChanged ? null : snapshot.accountId,
      }
      const plan = planEditTransactionCashEffects({
        before: snapshot,
        after: updatedTx,
        existingTransactions: os.transactions,
        cashAccounts: os.cashAccounts,
        creditCards: os.creditCards,
        octopusConfig: os.octopusConfig,
      })
      if (!plan.ok) {
        os.toast("Insufficient Real Cash", plan.error, "badge-red")
        return
      }
      const pending = os.setTransactions(
        (prev) => [...plan.extraTxs, ...prev.map((tx) => (tx.id === draft.id ? updatedTx : tx))],
        {
          extraCashDeltas: plan.extraCashDeltas,
          adjustCardTxIds: plan.extraTxs.map((tx) => tx.id),
        }
      )
      os.afterPersist(pending, () => {
        const suffix = plan.notes.length ? ` · ${plan.notes.join(" · ")}` : ""
        os.recordAction("Transaction Updated", `${draft.description}${suffix}`, "badge-blue", {
          type: "tx-update",
          before: snapshot,
          after: updatedTx,
          ...(plan.extraTxs.length ? { extraTxs: plan.extraTxs } : {}),
          ...(plan.extraCashDeltas ? { extraCashDeltas: plan.extraCashDeltas } : {}),
        })
        os.setTxModal(null)
      })
      return
    }
    const createdId = nextTxId(os.transactions)
    const nextCategory = categoryFromLedger(draft.category, draft.flow, draft.description)
    const status = resolveTransactionStatus({
      flow: draft.flow,
      source,
      creditCards: os.creditCards,
    })
    const resolvedPendingKey = draft.pendingKey
    const createdTx: Transaction = {
      id: createdId,
      date: draft.date,
      amount: signed,
      description: draft.description,
      category: nextCategory,
      status,
      source,
      createdAt: draft.pendingCreatedAt ?? new Date().toISOString(),
      excludeFromChart: isExcludedKpiCategory(nextCategory),
    }
    const plan = planNewTransactionsCashEffects({
      incomingTxs: [createdTx],
      existingTransactions: os.transactions,
      cashAccounts: os.cashAccounts,
      creditCards: os.creditCards,
      octopusConfig: os.octopusConfig,
    })
    if (!plan.ok) {
      os.toast("Insufficient Real Cash", plan.error, "badge-red")
      return
    }
    const pending = os.setTransactions((prev) => [createdTx, ...plan.extraTxs, ...prev], {
      extraCashDeltas: plan.extraCashDeltas,
      adjustCardTxIds: plan.extraTxs.map((tx) => tx.id),
    })
    if (resolvedPendingKey) os.resolvePendingKeys([resolvedPendingKey], "confirmed")
    os.afterPersist(pending, () => {
      const suffix = plan.notes.length ? ` · ${plan.notes.join(" · ")}` : ""
      os.recordAction(
        "Transaction Added",
        `${draft.description} (${formatSignedHkdDec(signed)})${suffix}`,
        signed > 0 ? "badge-green" : "badge-orange",
        {
          type: "tx-add",
          tx: createdTx,
          ...(resolvedPendingKey ? { pendingKey: resolvedPendingKey } : {}),
          ...(plan.extraTxs.length ? { extraTxs: plan.extraTxs } : {}),
          ...(plan.extraCashDeltas ? { extraCashDeltas: plan.extraCashDeltas } : {}),
        }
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

  function copyTx(tx: Transaction) {
    if (!os.ensureEditable()) return
    const flow = tx.amount < 0 ? "expense" : "income"
    const source = canonicalPaymentMethod(tx.source)
    os.setTxModal({
      id: null,
      flow,
      date: os.todayISO,
      amount: String(Math.abs(tx.amount)),
      description: tx.description,
      category: categoryFromLedger(tx.category, flow, tx.description),
      status: resolveTransactionStatus({
        flow,
        source,
        creditCards: os.creditCards,
      }),
      source,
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
      os.recordAction("Transaction Deleted", removed.description, "badge-red", {
        type: "tx-delete",
        tx: removed,
        index,
      })
    })
  }

  function editPendingItem(item: PendingConfirmation) {
    if (!os.ensureEditable()) return
    const flow = item.amount < 0 ? "expense" : "income"
    const source = canonicalPaymentMethod(item.source)
    os.setTxModal({
      id: null,
      flow,
      date: item.date,
      amount: String(Math.abs(item.amount)),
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
      <section className="init-reveal saas-card space-y-4 p-4 sm:p-5" style={{ animationDelay: "0.05s" }}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-3.5 sm:pb-4">
          <h2 className="order-1 truncate text-base font-semibold text-white">Transactions</h2>
          <div className="order-3 flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:order-2 lg:ml-auto lg:w-auto">
            <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
              <CycleToggle
                value={os.txRange}
                options={[
                  { value: "ALL", label: "All", toneClass: os.txDateStart ? "text-[#94a3b8]" : "font-semibold text-accent-orange" },
                  { value: "MTD", label: "MTD", toneClass: os.txDateStart ? "text-[#94a3b8]" : "font-semibold text-accent-orange" },
                  { value: "YTD", label: "YTD", toneClass: os.txDateStart ? "text-[#94a3b8]" : "font-semibold text-accent-orange" },
                ]}
                ariaLabel="Filter by range"
                className="font-mono"
                onChange={(range) => {
                  os.setTxRange(range)
                  os.setTxDateStart("")
                  os.setTxDateEnd("")
                }}
              />
              <div ref={pickerRef} className="relative shrink-0">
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
                    <div className="rounded-md border border-subtle bg-canvas px-2 py-1 text-center font-mono text-[10px] text-[#94a3b8]">
                      {os.txDateStart && os.txDateEnd
                        ? `Selected: ${os.txDateStart} → ${os.txDateEnd}`
                        : os.txDateStart
                          ? `From ${os.txDateStart} · pick end date`
                          : "Select 1 date or 2 dates for a range"}
                    </div>
                    <div className="grid grid-cols-7 text-center font-mono text-[10px] tracking-wider text-[#64748b] uppercase">{["Su","Mo","Tu","We","Th","Fr","Sa"].map((d) => <div key={d}>{d}</div>)}</div>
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
                                  ? "rounded-l-md bg-accent-orange font-semibold text-[#13151a] shadow-[0_0_10px_rgba(229,153,96,0.3)]"
                                  : isEnd
                                    ? isHoverPreview && pickerHoverIso === iso
                                      ? "rounded-r-md border border-accent-orange/70 bg-accent-orange/35 font-semibold text-white"
                                      : "rounded-r-md bg-accent-orange font-semibold text-[#13151a] shadow-[0_0_10px_rgba(229,153,96,0.3)]"
                                    : isBetween
                                      ? cn(
                                          "bg-accent-orange/20 font-medium text-accent-orange hover:bg-accent-orange/30",
                                          col === 0 && "rounded-l-md",
                                          col === 6 && "rounded-r-md"
                                        )
                                      : cn("rounded-md", has ? "text-accent-blue hover:bg-elevated" : "text-[#94a3b8] hover:bg-elevated")
                                : isStart
                                  ? "rounded-md bg-accent-orange font-semibold text-[#13151a] shadow-[0_0_10px_rgba(229,153,96,0.3)]"
                                  : cn("rounded-md", has ? "text-accent-blue hover:bg-elevated" : "text-[#94a3b8] hover:bg-elevated")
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
                    : "border-subtle bg-canvas text-[#64748b]"
                )}
              >
                <FilterX className="h-3.5 w-3.5" />
              </button>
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
                  onClick={() => {
                    const nextCategory = os.txCategory === cat ? "All" : cat
                    os.setTxCategory(nextCategory)
                    if (nextCategory !== "All") {
                      if (os.txRange !== "ALL") os.setTxRange("ALL")
                      if (os.txDateStart || os.txDateEnd) {
                        os.setTxDateStart("")
                        os.setTxDateEnd("")
                      }
                    }
                  }}
                >
                  <CategoryIcon name={cat} className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                </button>
              )
            })}
          </div>
          <div className="relative w-full sm:max-w-sm">
            <svg className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748b]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            <input
              type="search"
              aria-label="Search transactions"
              placeholder="Search description or category..."
              value={os.txSearch}
              onChange={(e) => {
                const nextSearch = e.target.value
                os.setTxSearch(nextSearch)
                if (nextSearch.trim()) {
                  if (os.txRange !== "ALL") os.setTxRange("ALL")
                  if (os.txDateStart || os.txDateEnd) {
                    os.setTxDateStart("")
                    os.setTxDateEnd("")
                  }
                }
              }}
              className="w-full rounded-lg border border-subtle bg-canvas py-1.5 pr-3 pl-8 text-[11px] text-white placeholder-[#64748b] placeholder:text-[11px] focus:border-strong focus:outline-none"
            />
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
                const entries = groupDayRowsWithTransportFold(date, rows)
                const transportExpanded = isTransportExpanded(date)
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
                                      <span className="truncate text-[13px] leading-snug font-medium text-white">Transport</span>
                                      <span className="shrink-0 rounded border border-subtle bg-elevated px-1.5 py-0.2 font-mono text-[10px] text-[#94a3b8] tabular-nums">{entry.rows.length}</span>
                                    </div>
                                    <ChevronDown className={cn("h-4 w-4 shrink-0 text-[#64748b] transition-transform duration-150", transportExpanded && "rotate-180 text-white")} />
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <TransportGroupSubtitle group={entry} sourceClass="font-mono text-[11px] text-[#64748b]" />
                                    <span className="whitespace-nowrap font-mono text-xs font-semibold text-accent-red tabular-nums">{formatSignedHkdDec(entry.total)}</span>
                                  </div>
                                </div>
                              </button>
                              {transportExpanded ? (
                                <div className="divide-y divide-subtle/50 border-t border-subtle/50 bg-surface/35 pl-3">
                                  {entry.rows.map((tx) => (
                                    <MobileTxRow key={tx.id} tx={tx} nested onEdit={openEdit} onDelete={deleteTx} onCopy={copyTx} />
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          )
                        }
                        return <MobileTxRow key={entry.tx.id} tx={entry.tx} onEdit={openEdit} onDelete={deleteTx} onCopy={copyTx} />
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
        <TransactionModal
          draft={os.txModal}
          todayISO={os.todayISO}
          transactions={os.transactions}
          creditCards={os.creditCards}
          cashAccounts={os.cashAccounts}
          octopusConfig={os.octopusConfig}
          onChange={os.setTxModal}
          onClose={() => os.setTxModal(null)}
          onSave={saveTx}
          onDelete={deleteTx}
        />
      ) : null}

      <div className={cn("modal-backdrop fixed inset-0 z-40", drawerTx ? "" : "hidden")} {...drawerBackdrop} />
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
          <div className="text-[13px] leading-snug font-medium break-words text-white">{tx.description}</div>
          <div className="-mt-0.5 -mr-1 flex shrink-0 items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
            <button type="button" title="Delete transaction" aria-label="Delete transaction" className="btn-del-tx cursor-pointer rounded-lg p-1 text-[#64748b] hover:text-accent-red" onClick={() => onDelete(tx.id)}>
              <TrashIcon />
            </button>
            <button type="button" title="Copy transaction to today" aria-label="Copy transaction to today" className="btn-copy-tx cursor-pointer rounded-lg p-1 text-[#64748b] hover:text-accent-blue" onClick={() => onCopy(tx)}>
              <CopyIcon />
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <TxSourceStatus tx={tx} sourceClass="font-mono text-[11px] text-[#64748b]" />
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
        <div className="font-medium text-white">{tx.description}</div>
        <div className="mt-0.5">
          <TxSourceStatus tx={tx} sourceClass="font-mono text-[10px] text-[#64748b]" />
        </div>
      </td>
      <td className={cn("px-3 py-3 text-right font-mono font-semibold whitespace-nowrap tabular-nums", tx.amount < 0 ? "text-accent-red" : "text-accent-green")}>{formatSignedHkdDec(tx.amount)}</td>
      <td className="w-20 py-3 pr-3 pl-2 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
        <div className="inline-flex items-center justify-end gap-0.5">
          <button type="button" title="Delete transaction" aria-label="Delete transaction" className="btn-del-tx cursor-pointer rounded-lg p-1.5 text-[#64748b] transition-colors hover:bg-elevated hover:text-accent-red" onClick={() => onDelete(tx.id)}>
            <TrashIcon />
          </button>
          <button type="button" title="Copy transaction to today" aria-label="Copy transaction to today" className="btn-copy-tx cursor-pointer rounded-lg p-1.5 text-[#64748b] transition-colors hover:bg-elevated hover:text-accent-blue" onClick={() => onCopy(tx)}>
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
              <span className="font-semibold text-white">{formatDayHeader(date)}</span>
              <span className="rounded border border-subtle bg-elevated px-1.5 py-0.2 text-[#94a3b8]">{rows.length} {rows.length === 1 ? "item" : "items"}</span>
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
                    <span className="font-medium text-white">Transport</span>
                    <span className="rounded border border-subtle bg-elevated px-1.5 py-0.2 font-mono text-[10px] text-[#94a3b8] tabular-nums">{entry.rows.length}</span>
                  </div>
                  <div className="mt-0.5">
                    <TransportGroupSubtitle group={entry} sourceClass="font-mono text-[10px] text-[#64748b]" />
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
                    className="inline-flex cursor-pointer items-center justify-center rounded-lg p-1.5 text-[#64748b] transition-colors hover:bg-elevated hover:text-white"
                    onClick={onToggleTransport}
                  >
                    <ChevronDown className={cn("h-4 w-4 transition-transform duration-150", transportExpanded && "rotate-180 text-white")} />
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