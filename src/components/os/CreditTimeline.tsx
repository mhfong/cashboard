import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { AlarmClockPlus, Trash2 } from "lucide-react"
import { DescriptionSuggestInput } from "@/components/os/DescriptionSuggestInput.tsx"
import { FilterDropdown } from "@/components/os/FilterDropdown.tsx"
import { addDaysIso, addMonthsIso, daysBetweenIso, formatComboNet, formatHkdDec, formatHkdInt, formatTimelineCompactHkd, parseIsoDate } from "@/os/format.ts"
import {
  TL_COL_EMPTY,
  TL_COL_EVENT,
  canonicalCategory,
  creditTimelineWindow,
  dayOfMonthFromIso,
  getCardPostSpent,
  getCardStatementDue,
  incomeDatesInWindow,
  regularExpenseDatesInWindow,
  timelineColumnLayout,
  timelineCycleForCard,
  type TransactionSuggestion,
} from "@/os/logic.ts"
import { canonicalPaymentMethod, paymentMethodOptions } from "@/os/payment-methods.ts"
import { useOs } from "@/os/store.tsx"
import type { RegularExpense, RegularExpenseCategory } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"
import { useBackdropClose } from "@/lib/use-backdrop-close.ts"

const TL_LABEL_DESKTOP = 104
const TL_LABEL_MOBILE = 76
const TL_COL_EVENT_MOBILE = 68
const TL_COL_EMPTY_MOBILE = 20
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

function useCompactTimeline(): boolean {
  const [compact, setCompact] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 639px)").matches
      : false
  )

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return
    const mq = window.matchMedia("(max-width: 639px)")
    const sync = () => setCompact(mq.matches)
    sync()
    mq.addEventListener("change", sync)
    return () => mq.removeEventListener("change", sync)
  }, [])

  return compact
}

export function CreditTimeline() {
  const os = useOs()
  const compact = useCompactTimeline()
  const labelW = compact ? TL_LABEL_MOBILE : TL_LABEL_DESKTOP
  const eventW = compact ? TL_COL_EVENT_MOBILE : TL_COL_EVENT
  const emptyW = compact ? TL_COL_EMPTY_MOBILE : TL_COL_EMPTY
  const canvasRef = useRef<HTMLDivElement>(null)
  const drag = useRef({ down: false, startX: 0, scroll: 0 })
  const incomeMenuRef = useRef<HTMLDivElement>(null)
  const [incomeMenuOpen, setIncomeMenuOpen] = useState(false)
  const [incomeDayDraft, setIncomeDayDraft] = useState(String(os.incomeDay))
  const [regularOpen, setRegularOpen] = useState(false)
  const [editingRegularId, setEditingRegularId] = useState<string | null>(null)
  const [regCategory, setRegCategory] = useState<RegularExpenseCategory>("Bills")
  const [regDay, setRegDay] = useState("1")
  const [regDesc, setRegDesc] = useState("")
  const [regAmount, setRegAmount] = useState("")
  const [regSource, setRegSource] = useState("FPS")
  const methodOptions = useMemo(
    () => paymentMethodOptions(regSource, os.creditCards),
    [os.creditCards, regSource]
  )
  const regularSuggestTransactions = useMemo(
    () =>
      os.transactions.filter((tx) => {
        if (Number(tx.amount) >= 0) return false
        const cat = canonicalCategory(tx.category).toLowerCase()
        return cat === "home" || cat === "bills" || cat === "bill"
      }),
    [os.transactions]
  )

  function applyExpenseSuggestion(suggestion: TransactionSuggestion) {
    const tx = suggestion.latestTx
    const cat: RegularExpenseCategory = canonicalCategory(tx.category) === "Home" ? "Home" : "Bills"
    const dayOfMonth = dayOfMonthFromIso(tx.date, 1)
    const amount = Math.round((Math.abs(Number(tx.amount)) + Number.EPSILON) * 100) / 100
    const source = canonicalPaymentMethod(tx.source) || "FPS"
    setRegCategory(cat)
    setRegDay(String(dayOfMonth))
    setRegDesc(suggestion.description)
    if (Number.isFinite(amount) && amount > 0) setRegAmount(amount.toFixed(2))
    setRegSource(source)
  }
  const { incomeDates, regularByDate } = useMemo(() => {
    const win = creditTimelineWindow(os.todayISO)
    return {
      incomeDates: incomeDatesInWindow(win.start, win.days, os.incomeDay),
      regularByDate: regularExpenseDatesInWindow(win.start, win.days, os.regularExpenses),
    }
  }, [os.incomeDay, os.regularExpenses, os.todayISO])
  const incomeDateSet = useMemo(() => new Set(incomeDates), [incomeDates])
  const regularDateEntries = useMemo(() => [...regularByDate.entries()], [regularByDate])

  const resetRegularForm = useCallback(() => {
    setEditingRegularId(null)
    setRegCategory("Bills")
    setRegDay("1")
    setRegDesc("")
    setRegAmount("")
    setRegSource("FPS")
  }, [])

  const closeRegularModal = useCallback(() => {
    setRegularOpen(false)
    resetRegularForm()
  }, [resetRegularForm])
  const regularBackdrop = useBackdropClose(closeRegularModal)

  function startEditRegularExpense(item: RegularExpense) {
    setEditingRegularId(item.id)
    setRegCategory(item.category)
    setRegDay(String(item.dayOfMonth))
    setRegDesc(item.description)
    setRegAmount(item.amount.toFixed(2))
    setRegSource(canonicalPaymentMethod(item.source) || "FPS")
  }

  function submitRegularExpense() {
    if (!os.ensureEditable()) return
    const desc = regDesc.trim()
    const amount = Math.round((Number(regAmount) + Number.EPSILON) * 100) / 100
    const day = Math.trunc(Number(regDay))
    if (!desc || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(day) || day < 1 || day > 31) {
      return
    }
    const payload = {
      description: desc,
      category: regCategory,
      dayOfMonth: day,
      amount,
      source: canonicalPaymentMethod(regSource) || "FPS",
    }
    if (editingRegularId) {
      const updated = os.updateRegularExpense(editingRegularId, payload)
      if (updated) {
        os.toast(
          "Regular Expense Updated",
          `${updated.description} (${updated.category} · Day ${updated.dayOfMonth})`,
          "badge-amber"
        )
      }
      resetRegularForm()
      return
    }
    const created = os.addRegularExpense(payload)
    os.toast(
      "Regular Expense Added",
      `${created.description} (${created.category} · Day ${created.dayOfMonth})`,
      "badge-green"
    )
    setRegDesc("")
    setRegAmount("")
  }

  useEffect(() => {
    if (!incomeMenuOpen && !regularOpen) return
    function onPointerDown(event: MouseEvent) {
      if (incomeMenuOpen && incomeMenuRef.current && !incomeMenuRef.current.contains(event.target as Node)) {
        setIncomeMenuOpen(false)
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIncomeMenuOpen(false)
        closeRegularModal()
      }
    }
    document.addEventListener("mousedown", onPointerDown)
    window.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      window.removeEventListener("keydown", onKey)
    }
  }, [closeRegularModal, incomeMenuOpen, regularOpen])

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
          amtStr: formatTimelineCompactHkd(dueAmt),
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
          amtStr: formatTimelineCompactHkd(nextDueAmt),
          fullTitle: `${c.name} Next Statement Due · ${formatHkdInt(nextDueAmt)} (${nextDueDate})`,
          badge: "badge-blue",
        })
      }
      const cardKey = canonicalPaymentMethod(c.name).toLowerCase()
      let paidDate = c.lastPaidDate ?? null
      let paidAmt = Math.max(0, Number(c.lastPaidAmount) || 0)
      if (!paidDate || paidAmt <= 0) {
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
          amtStr: formatTimelineCompactHkd(paidAmt),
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
          amtStr: formatTimelineCompactHkd(amt),
          fullTitle: `${tx.description || `${c.name} Borrow`} · ${formatHkdInt(amt)} (${tx.date})`,
          badge: isPending ? "badge-purple" : "badge-green",
        })
      }
      return {
        name: c.name,
        sub: `Cut ${cycle.statementDate.slice(5)}`,
        lastStatementDate: cycle.statementDate ? addMonthsIso(cycle.statementDate, -1) : "",
        statementDate: cycle.statementDate,
        nextStatementDate: cycle.statementDate ? addMonthsIso(cycle.statementDate, 1) : "",
        events,
      }
    })
  }, [os.creditCards, os.transactions, os.todayISO])

  const layout = useMemo(() => {
    const eventDates = [
      ...incomeDates,
      ...regularDateEntries.map(([date]) => date),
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
    return timelineColumnLayout(os.todayISO, eventDates, maxEventsPerDate, {
      eventWidth: eventW,
      emptyWidth: emptyW,
    })
  }, [emptyW, eventW, incomeDates, lanes, os.todayISO, regularDateEntries])

  const paidByDate = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const lane of lanes) {
      for (const ev of lane.events) {
        if (ev.label !== "Paid") continue
        const list = map.get(ev.date)
        if (list) list.push(ev.fullTitle)
        else map.set(ev.date, [ev.fullTitle])
      }
    }
    return map
  }, [lanes])

  const { start: tlStart, days: tlDays, widths: colWidths, offsets: colOffsets } = layout
  const tlEnd = addDaysIso(tlStart, Math.max(0, tlDays - 1))
  const todayIdx = daysBetweenIso(tlStart, os.todayISO)
  const totalW = labelW + layout.total
  const todayOffset = (colOffsets[todayIdx] ?? 0) + Math.floor((colWidths[todayIdx] ?? 0) / 2)
  const todayLineLeft = labelW + todayOffset

  const { creditCards, transactions, projection, todayISO, hideAmounts } = os
  const monthlyIncomeAmt = useMemo(() => {
    const curMonth = todayISO.slice(0, 7)
    const salaryTxs = transactions.filter(
      (tx) => canonicalCategory(tx.category).toLowerCase() === "salary" && (Number(tx.amount) || 0) > 0
    )
    let latestMonth = ""
    for (const tx of salaryTxs) {
      const m = tx.date.slice(0, 7)
      if ((!curMonth || m <= curMonth) && m > latestMonth) latestMonth = m
    }
    if (latestMonth) {
      return salaryTxs
        .filter((tx) => tx.date.slice(0, 7) === latestMonth)
        .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0)
    }
    return projection.projectedMonthlyIncome
  }, [projection.projectedMonthlyIncome, todayISO, transactions])

  const comingEventGroups = useMemo(() => {
    void hideAmounts
    const events: {
      key: string
      date: string
      kind: string
      badge: string
      title: string
      amount: string | null
      amountClass: string
      priority: number
    }[] = []
    for (const c of creditCards) {
      const cycle = timelineCycleForCard(c, todayISO)
      const dueAmt = getCardStatementDue(c)
      if (dueAmt > 0 && cycle.dueDate >= todayISO && cycle.dueDate <= tlEnd) {
        events.push({
          key: `due-${c.id}-${cycle.dueDate}`,
          date: cycle.dueDate,
          kind: "Due",
          badge: "badge-red",
          title: `${c.name} statement payment due`,
          amount: formatHkdInt(dueAmt),
          amountClass: "text-accent-red",
          priority: 0,
        })
      } else if (dueAmt === 0) {
        const nextDueAmt = getCardPostSpent(c)
        const nextDueDate = cycle.dueDate ? addMonthsIso(cycle.dueDate, 1) : ""
        if (nextDueAmt > 0 && nextDueDate >= todayISO && nextDueDate <= tlEnd) {
          events.push({
            key: `next-due-${c.id}-${nextDueDate}`,
            date: nextDueDate,
            kind: "Next Due",
            badge: "badge-blue",
            title: `${c.name} next statement due`,
            amount: formatHkdInt(nextDueAmt),
            amountClass: "text-accent-blue",
            priority: 1,
          })
        }
      }
    }
    const nextIncomeIso = [...incomeDates].sort().find((iso) => iso >= todayISO && iso <= tlEnd)
    if (nextIncomeIso) {
      events.push({
        key: `income-${nextIncomeIso}`,
        date: nextIncomeIso,
        kind: "Income",
        badge: "badge-green",
        title: "Monthly income credited",
        amount: monthlyIncomeAmt > 0 ? formatComboNet(monthlyIncomeAmt) : null,
        amountClass: "text-accent-green",
        priority: 2,
      })
    }
    const seenRegularIds = new Set<string>()
    for (const [iso, dayRegulars] of [...regularDateEntries].sort(([a], [b]) => a.localeCompare(b))) {
      if (iso < todayISO || iso > tlEnd) continue
      for (const item of dayRegulars) {
        if (seenRegularIds.has(item.id)) continue
        seenRegularIds.add(item.id)
        events.push({
          key: `reg-${item.id}-${iso}`,
          date: iso,
          kind: item.category,
          badge: item.category === "Home" ? "badge-purple" : "badge-red",
          title: item.description,
          amount: formatHkdDec(-item.amount),
          amountClass: "text-accent-red",
          priority: 1,
        })
      }
    }
    events.sort((a, b) => a.date.localeCompare(b.date) || a.priority - b.priority || a.title.localeCompare(b.title))

    const grouped = new Map<
      string,
      {
        date: string
        dateLabel: string
        daysAhead: number
        inDaysLabel: string
        items: typeof events
      }
    >()
    for (const ev of events) {
      const existing = grouped.get(ev.date)
      if (existing) {
        existing.items.push(ev)
        continue
      }
      const dt = parseIsoDate(ev.date)
      const daysAhead = daysBetweenIso(todayISO, ev.date)
      grouped.set(ev.date, {
        date: ev.date,
        dateLabel: `${MONTH_SHORT[dt.getMonth()] ?? ""} ${dt.getDate()}`,
        daysAhead,
        inDaysLabel: daysAhead <= 0 ? "Today" : daysAhead === 1 ? "Tomorrow" : `In ${daysAhead}d`,
        items: [ev],
      })
    }
    return [...grouped.values()]
  }, [creditCards, hideAmounts, incomeDates, monthlyIncomeAmt, regularDateEntries, tlEnd, todayISO])
  const comingEventCount = comingEventGroups.reduce((sum, group) => sum + group.items.length, 0)

  const prevRecenterRef = useRef(os.tlRecenter)

  useEffect(() => {
    const vp = canvasRef.current
    if (!vp) return
    const visiblePlotW = Math.max(0, vp.clientWidth - labelW)
    const targetLeft = Math.max(0, todayOffset - visiblePlotW / 2)
    if (prevRecenterRef.current !== os.tlRecenter) {
      prevRecenterRef.current = os.tlRecenter
      if (typeof vp.scrollTo === "function") {
        vp.scrollTo({ left: targetLeft, behavior: "smooth" })
        return
      }
    }
    vp.scrollLeft = targetLeft
  }, [labelW, os.tlRecenter, todayOffset])

  return (
    <section id="timeline-section" className="init-reveal saas-card p-3.5 sm:p-5" style={{ animationDelay: "0.14s" }}>
      <div className="space-y-3 border-b border-subtle pb-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="min-w-0 text-base font-semibold leading-snug text-white">Credit Card Due, Borrow & Income Timeline</h2>
          <button
            type="button"
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 py-1 font-mono text-[11px] font-medium whitespace-nowrap text-[#cbd5e1] transition-colors hover:border-strong hover:text-white"
            onClick={() => setRegularOpen(true)}
          >
            <AlarmClockPlus className="h-3.5 w-3.5 shrink-0" />
            <span>Schedule Expense</span>
          </button>
        </div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5 font-mono text-[10px] text-[#94a3b8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-3 rounded-[2px] border border-[#64748b]/50 bg-[#64748b]/25" />
              <span>Past Statement</span>
            </span>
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
            <button
              type="button"
              title="Manage scheduled Home & Bills regular expenses"
              onClick={() => setRegularOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-[#94a3b8] transition-colors hover:bg-elevated hover:text-white"
            >
              <span className="h-2.5 w-0.5 rounded-full bg-accent-red" />
              <span>Regular{os.regularExpenses.length > 0 ? ` (${os.regularExpenses.length})` : ""}</span>
            </button>
          </div>
          <button
            type="button"
            title="Center on Today"
            className="inline-flex shrink-0 cursor-pointer items-center rounded-lg border border-subtle bg-canvas px-2.5 py-1 font-mono text-[11px] font-medium text-accent-amber transition-colors hover:border-strong hover:bg-elevated"
            onClick={() => os.setTlRecenter((n) => n + 1)}
          >
            Today
          </button>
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
            <div style={{ width: labelW }} className="sticky left-0 z-20 flex shrink-0 items-center border-r border-subtle bg-surface px-2.5 py-2 font-mono text-[10px] tracking-wider text-[#64748b] uppercase sm:px-3">Account</div>
            <div className="flex">
              {Array.from({ length: tlDays }, (_, i) => {
                const iso = addDaysIso(tlStart, i)
                const dt = parseIsoDate(iso)
                const isToday = i === todayIdx
                const isIncome = incomeDateSet.has(iso)
                const dayPaidTitles = paidByDate.get(iso) ?? []
                const isPaidDay = dayPaidTitles.length > 0
                const dayRegulars: RegularExpense[] = regularByDate.get(iso) ?? []
                const hasHome = dayRegulars.some((item) => item.category === "Home")
                const hasBill = dayRegulars.some((item) => item.category === "Bills")
                const colW = colWidths[i] ?? eventW
                const isEventCol = colW >= eventW
                const monthLabel = `${MONTH_SHORT[dt.getMonth()]} ${dt.getDate()}`
                const headerTags: { label: string; cls: string }[] = []
                if (isToday) headerTags.push({ label: "Today", cls: "text-accent-amber" })
                if (isIncome) headerTags.push({ label: "Income", cls: "text-accent-green" })
                if (isPaidDay) headerTags.push({ label: "Paid", cls: "text-accent-green" })
                if (hasHome) headerTags.push({ label: "Home", cls: "text-accent-red" })
                if (hasBill) headerTags.push({ label: "Bill", cls: "text-accent-red" })
                const headerTitles = [
                  isIncome ? `Monthly Income (${iso})` : "",
                  ...dayRegulars.map((item) => `${item.category}: ${item.description} (${formatHkdDec(-item.amount)})`),
                ].filter(Boolean)
                return (
                  <div
                    key={iso}
                    title={headerTitles.join(" · ") || monthLabel}
                    style={{ width: colW }}
                    className={cn(
                      "shrink-0 overflow-hidden border-l border-subtle/50 py-1.5 text-center font-mono sm:py-2",
                      isEventCol ? "text-[9px] sm:text-[10px]" : "px-0 text-[9px]",
                      isToday
                        ? "bg-[#ecc46b]/15 font-bold text-accent-amber"
                        : isIncome || isPaidDay
                          ? "bg-[#68d391]/15 font-bold text-accent-green"
                          : dayRegulars.length > 0
                            ? "bg-[#f07178]/15 font-bold text-accent-red"
                            : "text-[#64748b]"
                    )}
                  >
                    <div className="truncate">{isEventCol ? monthLabel : dt.getDate()}</div>
                    {headerTags.length > 0 ? (
                      <div className="truncate text-[8px] uppercase sm:text-[9px]">
                        {headerTags.map((tag, tagIdx) => (
                          <span key={tag.label}>
                            {tagIdx > 0 ? <span className="text-[#64748b]"> · </span> : null}
                            <span className={tag.cls}>{tag.label}</span>
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
          <div className="relative">
            {lanes.map((lane) => {
              const lastStmtIdx = lane.lastStatementDate ? daysBetweenIso(tlStart, lane.lastStatementDate) : -1
              const stmtIdx = lane.statementDate ? daysBetweenIso(tlStart, lane.statementDate) : -1
              const nextStmtIdx = lane.nextStatementDate ? daysBetweenIso(tlStart, lane.nextStatementDate) : -1
              const hasLastStmtCut = Boolean(lane.lastStatementDate)
              const hasStmtCut = Boolean(lane.statementDate)
              const hasNextStmtCut = Boolean(lane.nextStatementDate)
              return (
                <div key={lane.name} className="flex h-13 items-stretch border-t border-subtle/60 sm:h-14">
                  <div style={{ width: labelW }} className="sticky left-0 z-20 flex shrink-0 flex-col justify-center border-r border-subtle bg-surface/95 px-2 sm:px-3">
                    <div className="truncate text-[11px] font-semibold text-white sm:text-xs">{lane.name}</div>
                    <div className="truncate font-mono text-[9px] text-[#64748b] sm:text-[10px]">{lane.sub}</div>
                  </div>
                  <div className="relative flex flex-1">
                    {Array.from({ length: tlDays }, (_, i) => {
                      const isTodayCell = i === todayIdx
                      const isPastStmt = hasLastStmtCut && i <= lastStmtIdx
                      const isBeforeStmt = hasStmtCut && !isPastStmt && i <= stmtIdx
                      const isNextStmt = hasNextStmtCut && i > nextStmtIdx
                      const colW = colWidths[i] ?? 0
                      const baseBg = hasStmtCut
                        ? isPastStmt
                          ? "rgba(82,88,102,0.22)"
                          : isBeforeStmt
                            ? "rgba(240,113,120,0.065)"
                            : isNextStmt
                              ? "rgba(104,211,145,0.075)"
                              : "rgba(118,185,240,0.075)"
                        : undefined
                      const boxShadow = hasStmtCut
                        ? isPastStmt
                          ? "inset 0 2px 0 rgba(100,116,139,0.28)"
                          : isBeforeStmt
                            ? "inset 0 2px 0 rgba(240,113,120,0.24)"
                            : isNextStmt
                              ? "inset 0 2px 0 rgba(104,211,145,0.28)"
                              : "inset 0 2px 0 rgba(118,185,240,0.28)"
                        : undefined
                      const cellStyle = {
                        width: colW,
                        backgroundColor: isTodayCell ? "rgba(236,196,107,0.14)" : baseBg,
                        ...(boxShadow ? { boxShadow } : {}),
                      }
                      const cellTitle = hasStmtCut
                        ? isPastStmt
                          ? `Past Statement (Up to ${lane.lastStatementDate})`
                          : isBeforeStmt
                            ? `Before Statement (${lane.lastStatementDate ? `${addDaysIso(lane.lastStatementDate, 1)} – ` : "Cut "}${lane.statementDate})`
                            : isNextStmt
                              ? `Next Statement (From ${addDaysIso(lane.nextStatementDate, 1)})`
                              : `After Statement (${addDaysIso(lane.statementDate, 1)} – ${lane.nextStatementDate})`
                        : undefined
                      return (
                        <div
                          key={i}
                          title={cellTitle}
                          style={cellStyle}
                          className="h-full shrink-0 border-l border-subtle/35"
                        />
                      )
                    })}
                    {hasLastStmtCut && lastStmtIdx >= 0 && lastStmtIdx < tlDays - 1 ? (
                      <div
                        title={`Last Statement Cut: ${lane.lastStatementDate}`}
                        style={{ left: colOffsets[lastStmtIdx + 1] }}
                        className="pointer-events-none absolute top-0 bottom-0 z-[5] w-0 border-l-[1.5px] border-dashed border-[#64748b]/45"
                      />
                    ) : null}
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
                          style={{ left: (colOffsets[idx] ?? 0) + 2, width: Math.max(16, colW - 4) }}
                          className="absolute top-1.5 bottom-1.5 flex items-stretch gap-1"
                        >
                          {dayEvents.map((ev) => (
                            <div
                              key={`${lane.name}-${ev.key}`}
                              title={ev.fullTitle}
                              className={cn(
                                "flex min-w-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-lg px-1 text-center font-mono leading-tight sm:px-1.5",
                                ev.badge
                              )}
                            >
                              <span className="max-w-full truncate text-[8px] font-semibold tracking-wide uppercase sm:text-[9px]">{ev.label}</span>
                              <span className="max-w-full truncate text-[9px] font-bold tabular-nums sm:text-[10px]">{ev.amtStr}</span>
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
              className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-accent-amber shadow-[0_0_8px_rgba(236,196,107,0.65)]"
            />
            {incomeDates.map((iso) => {
              const idx = daysBetweenIso(tlStart, iso)
              if (idx < 0 || idx >= tlDays) return null
              const lineLeft = labelW + (colOffsets[idx] ?? 0) + Math.floor((colWidths[idx] ?? 0) / 2)
              return (
                <div
                  key={`income-line-${iso}`}
                  title={`Monthly Income (${iso})`}
                  style={{ left: lineLeft }}
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-accent-green shadow-[0_0_8px_rgba(104,211,145,0.65)]"
                />
              )
            })}
            {[...paidByDate.entries()].map(([iso, titles]) => {
              if (incomeDateSet.has(iso)) return null
              const idx = daysBetweenIso(tlStart, iso)
              if (idx < 0 || idx >= tlDays) return null
              const lineLeft = labelW + (colOffsets[idx] ?? 0) + Math.floor((colWidths[idx] ?? 0) / 2)
              return (
                <div
                  key={`paid-line-${iso}`}
                  data-testid="timeline-paid-line"
                  title={`Paid Due: ${titles.join(" · ")}`}
                  style={{ left: lineLeft }}
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-accent-green/80 shadow-[0_0_8px_rgba(104,211,145,0.5)]"
                />
              )
            })}
            {regularDateEntries.map(([iso, dayRegulars]) => {
              const idx = daysBetweenIso(tlStart, iso)
              if (idx < 0 || idx >= tlDays) return null
              const lineLeft = labelW + (colOffsets[idx] ?? 0) + Math.floor((colWidths[idx] ?? 0) / 2)
              const summary = dayRegulars
                .map((item) => `${item.category}: ${item.description} (${formatHkdDec(-item.amount)})`)
                .join(" · ")
              return (
                <div
                  key={`regular-line-${iso}`}
                  data-testid="timeline-regular-line"
                  title={`${summary} (${iso})`}
                  style={{ left: lineLeft }}
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-accent-red shadow-[0_0_8px_rgba(240,113,120,0.65)]"
                />
              )
            })}
          </div>
        </div>
      </div>

      <div aria-label="Coming Events" className="mt-4 border-t border-subtle pt-3.5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase">
            Coming Events
          </span>
          <span className="font-mono text-[10px] text-[#64748b]">
            {comingEventCount > 0 ? `Earliest → Latest · ${comingEventCount} upcoming` : "No upcoming events"}
          </span>
        </div>
        {comingEventGroups.length > 0 ? (
          <ol className="space-y-0">
            {comingEventGroups.map((group, groupIdx) => {
              const isLast = groupIdx === comingEventGroups.length - 1
              const isToday = group.daysAhead <= 0
              const isSoon = group.daysAhead > 0 && group.daysAhead <= 3
              const dotClass = isToday
                ? "bg-accent-amber ring-accent-amber/25"
                : isSoon
                  ? "bg-accent-orange ring-accent-orange/25"
                  : "bg-[#64748b] ring-white/10"
              const countdownClass = isToday
                ? "text-accent-amber"
                : isSoon
                  ? "text-accent-orange"
                  : "text-[#64748b]"
              return (
                <li key={group.date} className="flex items-stretch gap-3">
                  <div className="w-[74px] shrink-0 pt-2 text-right sm:w-[92px]">
                    <div className={cn("font-mono text-xs font-semibold leading-tight", isToday ? "text-accent-amber" : "text-white")}>
                      {group.dateLabel}
                    </div>
                    <div className={cn("mt-0.5 font-mono text-[10px] leading-tight", countdownClass)}>
                      {group.inDaysLabel}
                    </div>
                  </div>
                  <div className="flex flex-col items-center pt-2.5">
                    <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full ring-4", dotClass)} />
                    {!isLast ? <span className="mt-1.5 w-px flex-1 bg-subtle" /> : null}
                  </div>
                  <div className={cn("min-w-0 flex-1 space-y-1.5", !isLast && "pb-3")}>
                    {group.items.map((ev) => (
                      <div
                        key={ev.key}
                        className="flex items-center justify-between gap-3 rounded-lg border border-subtle/80 bg-canvas/70 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className={cn("shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase", ev.badge)}>
                            {ev.kind}
                          </span>
                          <span className="min-w-0 break-words font-medium text-white">{ev.title}</span>
                        </div>
                        {ev.amount ? (
                          <span className={cn("shrink-0 font-mono text-xs font-semibold tabular-nums", ev.amountClass)}>
                            {ev.amount}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </li>
              )
            })}
          </ol>
        ) : (
          <div className="rounded-lg border border-subtle/70 bg-canvas/50 px-3 py-2.5 font-mono text-[11px] text-[#64748b]">
            No upcoming card due dates, income, or regular expenses in this timeline window.
          </div>
        )}
      </div>

      {regularOpen
        ? createPortal(
            <div
              className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
              {...regularBackdrop}
            >
          <div
            role="dialog"
            aria-label="Regular Expenses"
            className="saas-card max-h-[90vh] w-full max-w-md overflow-y-auto p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <div>
                <h3 className="text-sm font-semibold text-white">Regular Expenses</h3>
                <p className="mt-0.5 font-mono text-[11px] text-[#64748b]">
                  Shown on Timeline & scheduled to Pending to Confirm each month
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Regular Expenses"
                className="cursor-pointer font-mono text-[#94a3b8] hover:text-white"
                onClick={closeRegularModal}
              >
                ✕
              </button>
            </div>

            {os.regularExpenses.length > 0 ? (
              <ul className="mt-3 divide-y divide-subtle/60 rounded-lg border border-subtle bg-canvas/80 text-xs">
                {os.regularExpenses.map((item) => (
                  <li
                    key={item.id}
                    className={cn(
                      "flex items-center justify-between gap-2 px-3 py-2 transition-colors hover:bg-elevated/45",
                      editingRegularId === item.id && "bg-elevated/60"
                    )}
                  >
                    <button
                      type="button"
                      aria-label={`Edit ${item.description}`}
                      title={`Click to edit ${item.description}`}
                      className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left"
                      onClick={() => startEditRegularExpense(item)}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold",
                              item.category === "Home" ? "badge-purple" : "badge-red"
                            )}
                          >
                            {item.category}
                          </span>
                          <span className="truncate font-medium text-white">{item.description}</span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#64748b]">
                          Day {item.dayOfMonth} · {item.source}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono font-semibold text-accent-red tabular-nums">
                        {formatHkdDec(-item.amount)}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${item.description}`}
                      title={`Remove ${item.description}`}
                      className="shrink-0 cursor-pointer rounded-lg p-1 text-[#64748b] hover:bg-elevated hover:text-accent-red"
                      onClick={() => {
                        os.removeRegularExpense(item.id)
                        if (editingRegularId === item.id) resetRegularForm()
                        os.toast("Regular Expense Removed", item.description, "badge-amber")
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-3 rounded-lg border border-subtle bg-canvas/60 px-3 py-3 text-center font-mono text-[11px] text-[#64748b]">
                No regular Home or Bill expenses scheduled yet.
              </div>
            )}

            <form
              className="mt-4 space-y-3 border-t border-subtle pt-3 text-xs"
              onSubmit={(e) => {
                e.preventDefault()
                submitRegularExpense()
              }}
            >
              <DescriptionSuggestInput
                value={regDesc}
                transactions={regularSuggestTransactions}
                onChange={setRegDesc}
                onSelectSuggestion={applyExpenseSuggestion}
                filterSuggestion={(item) => item.count > 3}
                renderDetail={(item) => {
                  const tx = item.latestTx
                  const cat: RegularExpenseCategory = canonicalCategory(tx.category) === "Home" ? "Home" : "Bills"
                  const day = dayOfMonthFromIso(tx.date, 1)
                  const amt = Math.abs(Number(tx.amount) || 0)
                  const src = canonicalPaymentMethod(tx.source) || "FPS"
                  return `${cat} · Day ${day} · HK$ ${formatHkdDec(amt)} · ${src}`
                }}
              />

              <div className="grid grid-cols-2 gap-3">
                <div className="block font-medium text-[#94a3b8]">
                  Category
                  <FilterDropdown
                    value={regCategory}
                    options={[
                      { value: "Home", label: "Home" },
                      { value: "Bills", label: "Bills" },
                    ]}
                    ariaLabel="Regular expense category"
                    highlightNonDefault={false}
                    className="mt-1 w-full"
                    buttonClassName="w-full px-3 py-2 text-xs text-white"
                    onChange={(value) => setRegCategory(value === "Home" ? "Home" : "Bills")}
                  />
                </div>
                <label className="block font-medium text-[#94a3b8]">
                  Day of Month (1–31)
                  <input
                    required
                    type="number"
                    min={1}
                    max={31}
                    step={1}
                    aria-label="Regular expense day of month"
                    value={regDay}
                    onChange={(e) => setRegDay(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white focus:border-strong focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block font-medium text-[#94a3b8]">
                  Amount (HK$)
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0.00"
                    aria-label="Regular expense amount"
                    value={regAmount}
                    onChange={(e) => setRegAmount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white placeholder-[#64748b] focus:border-strong focus:outline-none"
                  />
                </label>
                <div className="block font-medium text-[#94a3b8]">
                  Payment Method
                  <FilterDropdown
                    value={regSource}
                    options={methodOptions.map((method) => ({ value: method, label: method }))}
                    ariaLabel="Regular expense payment method"
                    highlightNonDefault={false}
                    className="mt-1 w-full"
                    buttonClassName="w-full px-3 py-2 text-xs text-white"
                    onChange={setRegSource}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-subtle pt-2">
                {editingRegularId ? (
                  <button
                    type="button"
                    className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-[#94a3b8] hover:text-white"
                    onClick={resetRegularForm}
                  >
                    Cancel Edit
                  </button>
                ) : null}
                <button
                  type="button"
                  className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-[#94a3b8] hover:text-white"
                  onClick={closeRegularModal}
                >
                  Done
                </button>
                <button
                  type="submit"
                  className="cursor-pointer rounded-lg bg-accent-orange px-3.5 py-1.5 font-semibold text-[#13151a] hover:bg-[#eda772]"
                >
                  {editingRegularId ? "Save Changes" : "Add Regular Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
          )
        : null}
    </section>
  )
}
