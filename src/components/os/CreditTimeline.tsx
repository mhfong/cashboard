import { useEffect, useMemo, useRef, useState } from "react"
import { addDaysIso, addMonthsIso, daysBetweenIso, formatHkdInt, formatTimelineCompactHkd, parseIsoDate } from "@/os/format.ts"
import {
  TL_COL_EMPTY,
  TL_COL_EVENT,
  billExpenseDatesInWindow,
  canonicalCategory,
  creditTimelineWindow,
  getCardPostSpent,
  getCardStatementDue,
  homeExpenseDatesInWindow,
  incomeDatesInWindow,
  timelineColumnLayout,
  timelineCycleForCard,
} from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

const TL_LABEL_DESKTOP = 140
const TL_LABEL_MOBILE = 92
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
  const { incomeDates, homeDates, billDates } = useMemo(() => {
    const win = creditTimelineWindow(os.todayISO)
    return {
      incomeDates: incomeDatesInWindow(win.start, win.days, os.incomeDay),
      homeDates: homeExpenseDatesInWindow(win.start, win.days, os.incomeDay),
      billDates: billExpenseDatesInWindow(win.start, win.days),
    }
  }, [os.incomeDay, os.todayISO])
  const incomeDateSet = useMemo(() => new Set(incomeDates), [incomeDates])
  const homeDateSet = useMemo(() => new Set(homeDates), [homeDates])
  const billDateSet = useMemo(() => new Set(billDates), [billDates])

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
        statementDate: cycle.statementDate,
        nextStatementDate: cycle.statementDate ? addMonthsIso(cycle.statementDate, 1) : "",
        events,
      }
    })
  }, [os.creditCards, os.transactions, os.todayISO])

  const layout = useMemo(() => {
    const eventDates = [
      ...incomeDates,
      ...homeDates,
      ...billDates,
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
  }, [billDates, emptyW, eventW, homeDates, incomeDates, lanes, os.todayISO])

  const { start: tlStart, days: tlDays, widths: colWidths, offsets: colOffsets } = layout
  const todayIdx = daysBetweenIso(tlStart, os.todayISO)
  const totalW = labelW + layout.total
  const todayOffset = (colOffsets[todayIdx] ?? 0) + Math.floor((colWidths[todayIdx] ?? 0) / 2)
  const todayLineLeft = labelW + todayOffset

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
    const visiblePlotW = Math.max(0, vp.clientWidth - labelW)
    vp.scrollLeft = Math.max(0, todayOffset - visiblePlotW / 2)
  }, [labelW, os.tlRecenter, todayOffset])

  return (
    <section id="timeline-section" className="init-reveal saas-card p-3.5 sm:p-5" style={{ animationDelay: "0.14s" }}>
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
            <span className="inline-flex items-center gap-1.5" title="Auto Home expense (day after Income)">
              <span className="h-2.5 w-0.5 rounded-full bg-accent-red" />
              <span>Home</span>
            </span>
            <span className="inline-flex items-center gap-1.5" title="Auto Monthly Bills (1st of month)">
              <span className="h-2.5 w-0.5 rounded-full bg-accent-red" />
              <span>Bill</span>
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-subtle bg-canvas p-0.5 font-mono text-[11px]">
            <button type="button" title="Pan left 7 days" className="cursor-pointer rounded-md px-2 py-1 text-[#94a3b8] hover:bg-elevated hover:text-white" onClick={() => panDays(-1)}>‹ 7d</button>
            <button type="button" title="Center on Today" className="cursor-pointer rounded-md px-2 py-1 text-accent-amber hover:bg-elevated" onClick={() => os.setTlRecenter((n) => n + 1)}>Today</button>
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
            <div style={{ width: labelW }} className="sticky left-0 z-20 flex shrink-0 items-center border-r border-subtle bg-surface px-2.5 py-2 font-mono text-[10px] tracking-wider text-[#64748b] uppercase sm:px-3">Account</div>
            <div className="flex">
              {Array.from({ length: tlDays }, (_, i) => {
                const iso = addDaysIso(tlStart, i)
                const dt = parseIsoDate(iso)
                const isToday = i === todayIdx
                const isIncome = incomeDateSet.has(iso)
                const isHome = homeDateSet.has(iso)
                const isBill = billDateSet.has(iso)
                const colW = colWidths[i] ?? eventW
                const isEventCol = colW >= eventW
                const monthLabel = `${MONTH_SHORT[dt.getMonth()]} ${dt.getDate()}`
                const headerTags: { label: string; cls: string }[] = []
                if (isToday) headerTags.push({ label: "Today", cls: "text-accent-amber" })
                if (isIncome) headerTags.push({ label: "Income", cls: "text-accent-green" })
                if (isHome) headerTags.push({ label: "Home", cls: "text-accent-red" })
                if (isBill) headerTags.push({ label: "Bill", cls: "text-accent-red" })
                const headerTitles = [
                  isIncome ? `Monthly Income (${iso})` : "",
                  isHome ? `Home Expense (${iso})` : "",
                  isBill ? `Monthly Bill (${iso})` : "",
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
                        : isIncome
                          ? "bg-[#68d391]/15 font-bold text-accent-green"
                          : isHome || isBill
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
              const stmtIdx = lane.statementDate ? daysBetweenIso(tlStart, lane.statementDate) : -1
              const nextStmtIdx = lane.nextStatementDate ? daysBetweenIso(tlStart, lane.nextStatementDate) : -1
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
                          className={cn("h-full shrink-0 border-l border-subtle/35", !hasStmtCut && i === todayIdx && "bg-[#ecc46b]/5")}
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
            {homeDates.map((iso) => {
              const idx = daysBetweenIso(tlStart, iso)
              if (idx < 0 || idx >= tlDays) return null
              const lineLeft = labelW + (colOffsets[idx] ?? 0) + Math.floor((colWidths[idx] ?? 0) / 2)
              return (
                <div
                  key={`home-line-${iso}`}
                  data-testid="timeline-home-line"
                  title={`Home Expense (${iso})`}
                  style={{ left: lineLeft }}
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-accent-red shadow-[0_0_8px_rgba(240,113,120,0.65)]"
                />
              )
            })}
            {billDates.map((iso) => {
              const idx = daysBetweenIso(tlStart, iso)
              if (idx < 0 || idx >= tlDays) return null
              const lineLeft = labelW + (colOffsets[idx] ?? 0) + Math.floor((colWidths[idx] ?? 0) / 2)
              return (
                <div
                  key={`bill-line-${iso}`}
                  data-testid="timeline-bill-line"
                  title={`Monthly Bill (${iso})`}
                  style={{ left: lineLeft }}
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-accent-red shadow-[0_0_8px_rgba(240,113,120,0.65)]"
                />
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
