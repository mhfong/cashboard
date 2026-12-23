import { useMemo, type CSSProperties } from "react"
import { useNavigate } from "react-router"
import { useAppearance } from "@/os/appearance.ts"
import { formatCompactCalendarHkd, formatHkdInt, formatMonthYear, formatSignedHkdDec, parseIsoDate, toIsoDate } from "@/os/format.ts"
import { categoryMeta, getCardBorrowDate, getCardStatementDue, isExcludedKpiCategory, timelineCycleForCard } from "@/os/logic.ts"
import { CategoryIcon } from "@/os/BrandMark.tsx"
import { useOs } from "@/os/store.tsx"
import type { Transaction } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const DOT: Record<string, string> = {
  amber: "bg-accent-amber",
  green: "bg-accent-green",
  purple: "bg-accent-purple",
  blue: "bg-accent-blue",
  red: "bg-accent-red",
  orange: "bg-accent-orange",
}
type CalEvent = { title: string; amount: string; color: string; badge: string; kind?: string }

function buildCalendarMonthData(
  year: number,
  month: number,
  os: ReturnType<typeof useOs>
) {
  const eventsMap: Record<number, CalEvent[]> = {}
  const spendByDay: Record<number, number> = {}
  const incomeByDay: Record<number, number> = {}
  const txByDay: Record<number, Transaction[]> = {}
  const addEv = (iso: string, ev: CalEvent) => {
    const dt = parseIsoDate(iso)
    if (dt.getFullYear() !== year || dt.getMonth() !== month) return
    const d = dt.getDate()
    eventsMap[d] = [...(eventsMap[d] ?? []), ev]
  }
  os.transactions.forEach((tx) => {
    if (isExcludedKpiCategory(tx.category)) return
    const dt = parseIsoDate(tx.date)
    if (dt.getFullYear() !== year || dt.getMonth() !== month) return
    const d = dt.getDate()
    txByDay[d] = [...(txByDay[d] ?? []), tx]
    const amt = Number(tx.amount) || 0
    if (amt < 0 && !tx.excludeFromChart && tx.category !== "Investments" && tx.category !== "Credit Payment") {
      spendByDay[d] = (spendByDay[d] || 0) + Math.abs(amt)
    } else if (amt < 0 && tx.category === "Investments") {
      addEv(tx.date, { title: tx.description, amount: formatSignedHkdDec(amt), color: "blue", badge: "badge-blue", kind: "invest" })
    } else if (amt > 0 && !tx.excludeFromChart) {
      incomeByDay[d] = (incomeByDay[d] || 0) + amt
    }
  })
  os.creditCards.forEach((c) => {
    const stmtDue = getCardStatementDue(c)
    const cycle = timelineCycleForCard(c, os.todayISO)
    const statementDates = new Set([c.statementDate, cycle.statementDate])
    const dueDates = new Set([c.dueDate, cycle.dueDate])
    for (const iso of statementDates) {
      addEv(iso, { title: `${c.name} Statement Cut`, amount: formatHkdInt(stmtDue), color: "blue", badge: "badge-blue", kind: "statement" })
    }
    for (const iso of dueDates) {
      addEv(iso, { title: `${c.name} Payment Due`, amount: `-${formatHkdInt(stmtDue)}`, color: "amber", badge: "badge-amber", kind: "due" })
    }
    const borrowDates = new Set([getCardBorrowDate(c), cycle.borrowDate].filter((iso): iso is string => Boolean(iso)))
    for (const iso of borrowDates) {
      addEv(iso, { title: `${c.name} Borrow Window`, amount: formatHkdInt(c.maxBorrowCredit), color: "purple", badge: "badge-purple", kind: "borrow" })
    }
  })
  os.bills.forEach((b) => {
    addEv(b.dueDate, {
      title: b.name,
      amount: formatSignedHkdDec(-b.amount),
      color: b.status === "Paid" ? "green" : "amber",
      badge: b.status === "Paid" ? "badge-green" : "badge-amber",
      kind: "bill",
    })
  })
  if (!os.supabaseEnabled) {
    addEv(`${year}-${String(month + 1).padStart(2, "0")}-28`, {
      title: "Monthly Salary Direct Credit",
      amount: "+HK$ 58,000",
      color: "green",
      badge: "badge-green",
      kind: "income",
    })
  }
  return { eventsMap, spendByDay, incomeByDay, txByDay }
}

export function FinancialCalendar() {
  const navigate = useNavigate()
  const os = useOs()
  const { mode } = useAppearance()
  const isLight = mode === "light"
  const today = parseIsoDate(os.todayISO)
  const selectedIso = toIsoDate(new Date(os.calYear, os.calMonth, os.selectedCalDay))
  const monShort = MONTH_SHORT[os.calMonth] ?? "Nov"
  const firstDay = new Date(os.calYear, os.calMonth, 1).getDay()
  const daysInMonth = new Date(os.calYear, os.calMonth + 1, 0).getDate()
  const data = useMemo(
    () => buildCalendarMonthData(os.calYear, os.calMonth, os),
    [os]
  )

  const spendDays = []
  let maxSpend = 0
  let maxIncome = 0
  for (let d = 1; d <= daysInMonth; d += 1) {
    const sAmt = data.spendByDay[d] || 0
    const iAmt = data.incomeByDay[d] || 0
    if (sAmt > 0 && iAmt <= sAmt) {
      spendDays.push({ day: d, amount: sAmt })
      if (sAmt > maxSpend) maxSpend = sAmt
    }
    if (iAmt > maxIncome) maxIncome = iAmt
  }
  spendDays.sort((a, b) => b.amount - a.amount)
  const rankByDay: Record<number, number> = {}
  spendDays.slice(0, 3).forEach((td, idx) => { rankByDay[td.day] = idx + 1 })

  const selSpend = data.spendByDay[os.selectedCalDay] || 0
  const selIncome = data.incomeByDay[os.selectedCalDay] || 0
  const selRank = rankByDay[os.selectedCalDay] || 0
  const selTxs = data.txByDay[os.selectedCalDay] || []
  const selEvents = data.eventsMap[os.selectedCalDay] || []

  function shift(delta: number) {
    const next = new Date(os.calYear, os.calMonth + delta, 1)
    os.setCalYear(next.getFullYear())
    os.setCalMonth(next.getMonth())
    os.setSelectedCalDay(1)
  }

  function jumpToTx() {
    os.setTxReturnContext("Calendar")
    os.setTxCategory("All")
    os.setTxFlow("All")
    os.setTxStatus("All")
    os.setTxPaymentMethod("All")
    os.setTxSearch("")
    os.setTxDateStart(selectedIso)
    os.setTxDateEnd(selectedIso)
    navigate("/transactions")
  }

  return (
    <section id="financial-calendar-section" className="init-reveal saas-card card-tone-blue flex flex-col justify-between gap-3.5 p-4 sm:p-5" style={{ animationDelay: "0.54s" }}>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
          <h2 className="text-sm font-semibold text-ink">Financial Calendar</h2>
          <div className="flex items-center gap-1.5 font-mono text-xs">
            <button type="button" aria-label="Previous Month" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2 py-1 text-ink-secondary hover:bg-elevated-hover hover:text-ink" onClick={() => shift(-1)}>‹</button>
            <span className="min-w-[116px] rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-center font-semibold text-ink">{formatMonthYear(os.calYear, os.calMonth)}</span>
            <button type="button" aria-label="Next Month" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2 py-1 text-ink-secondary hover:bg-elevated-hover hover:text-ink" onClick={() => shift(1)}>›</button>
            <button type="button" title="Jump to Today" className="cursor-pointer rounded-lg border border-subtle bg-surface px-2 py-1 text-accent-orange hover:bg-elevated" onClick={() => { os.setCalYear(today.getFullYear()); os.setCalMonth(today.getMonth()); os.setSelectedCalDay(today.getDate()) }}>Today</button>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1 text-center font-mono text-[10px] tracking-wider text-ink-subtle uppercase sm:gap-1.5">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d}>{d}</div>)}
        </div>
        <div className="mt-1.5 grid grid-cols-7 gap-1 font-mono text-xs sm:gap-1.5">
          {Array.from({ length: firstDay }, (_, i) => (
            <div key={`pad-${i}`} className="h-14 rounded-lg border border-subtle/25 bg-canvas/35 sm:h-[70px]" />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const d = i + 1
            const spend = data.spendByDay[d] || 0
            const income = data.incomeByDay[d] || 0
            const net = income - spend
            const rank = rankByDay[d] || 0
            const isSelected = d === os.selectedCalDay
            const isToday =
              os.calYear === today.getFullYear() &&
              os.calMonth === today.getMonth() &&
              d === today.getDate()
            let cellBg = "bg-canvas hover:bg-surface border-subtle text-ink-secondary"
            let cellStyle: CSSProperties = {}
            let metric: React.ReactNode = <span className="h-3.5" />
            if (spend > 0 && net <= 0) {
              const ratio = maxSpend > 0 ? Math.min(1, spend / maxSpend) : 0.5
              const intensity = Math.pow(ratio, 0.78)
              const highContrast = isLight ? intensity >= 0.72 : intensity >= 0.55
              const bgAlpha = (
                isLight
                  ? (highContrast ? 0.86 + ((intensity - 0.72) / 0.28) * 0.1 : 0.08 + (intensity / 0.72) * 0.22)
                  : 0.09 + intensity * 0.68
              ).toFixed(3)
              const borderAlpha = (0.24 + intensity * 0.66).toFixed(3)
              const glowAlpha = (intensity * (isLight ? 0.2 : 0.28)).toFixed(3)
              cellStyle = {
                backgroundColor: `rgba(var(--heat-red-rgb), ${bgAlpha})`,
                borderColor: isSelected ? "var(--text-heading)" : `rgba(var(--heat-red-rgb), ${borderAlpha})`,
                ...(intensity >= 0.45 ? { boxShadow: `0 0 12px rgba(var(--heat-red-rgb), ${glowAlpha}), inset 0 0 10px rgba(var(--heat-red-rgb), ${(intensity * 0.16).toFixed(3)})` } : {}),
              }
              cellBg = isSelected
                ? (highContrast ? "text-white ring-1 ring-ink/80" : "text-ink ring-1 ring-ink/80")
                : (highContrast ? "text-white hover:brightness-105" : "text-ink hover:brightness-98")
              metric = (
                <span
                  className={cn("max-w-full truncate text-[9px] leading-none tabular-nums sm:text-[11px]", highContrast ? "font-bold text-white" : "font-semibold")}
                  style={highContrast ? undefined : { color: "var(--heat-red-text)" }}
                >
                  {formatCompactCalendarHkd(spend, "-")}
                </span>
              )
            } else if (income > 0 && net > 0) {
              const ratio = maxIncome > 0 ? Math.min(1, income / maxIncome) : 0.5
              const intensity = Math.pow(ratio, 0.78)
              const highContrast = isLight ? intensity >= 0.72 : intensity >= 0.55
              const bgAlpha = (
                isLight
                  ? (highContrast ? 0.86 + ((intensity - 0.72) / 0.28) * 0.1 : 0.08 + (intensity / 0.72) * 0.22)
                  : 0.09 + intensity * 0.66
              ).toFixed(3)
              const borderAlpha = (0.24 + intensity * 0.66).toFixed(3)
              const glowAlpha = (intensity * (isLight ? 0.2 : 0.26)).toFixed(3)
              cellStyle = {
                backgroundColor: `rgba(var(--heat-green-rgb), ${bgAlpha})`,
                borderColor: isSelected ? "var(--text-heading)" : `rgba(var(--heat-green-rgb), ${borderAlpha})`,
                ...(intensity >= 0.45 ? { boxShadow: `0 0 12px rgba(var(--heat-green-rgb), ${glowAlpha}), inset 0 0 10px rgba(var(--heat-green-rgb), ${(intensity * 0.16).toFixed(3)})` } : {}),
              }
              cellBg = isSelected
                ? (highContrast ? "text-white ring-1 ring-ink/80" : "text-ink ring-1 ring-ink/80")
                : (highContrast ? "text-white hover:brightness-105" : "text-ink hover:brightness-98")
              metric = (
                <span
                  className={cn("max-w-full truncate text-[9px] leading-none tabular-nums sm:text-[11px]", highContrast ? "font-bold text-white" : "font-semibold")}
                  style={highContrast ? undefined : { color: "var(--heat-green-text)" }}
                >
                  {formatCompactCalendarHkd(income, "+")}
                </span>
              )
            } else if (isSelected) {
              cellBg = "bg-elevated border-strong text-ink"
            } else if (isToday) {
              cellBg = "bg-surface border-strong text-accent-orange"
            }
            return (
              <button
                key={d}
                type="button"
                title={`${monShort} ${d}${spend > 0 ? ` · Expense: -${formatHkdInt(spend)}${rank ? ` (#${rank} Spend)` : ""}` : ""}${income > 0 ? ` · Income: +${formatHkdInt(income)}` : ""}`}
                style={cellStyle}
                className={cn("cal-day-btn relative flex h-14 flex-col items-stretch justify-between overflow-hidden rounded-lg border p-1.5 text-left transition-all sm:h-[70px] sm:p-2", cellBg)}
                onClick={() => os.setSelectedCalDay(d)}
              >
                <div className="flex items-center justify-between gap-0.5 leading-none">
                  <span className={cn("text-[11px] sm:text-xs", isSelected || rank || income > 0 ? "font-bold" : isToday ? "font-semibold text-accent-orange" : "font-medium")}>{d}</span>
                  {rank === 1 ? (
                    <span className="rounded border border-accent-red/70 bg-surface/90 px-1 text-[8px] font-bold leading-tight text-accent-red sm:text-[9px]">#1</span>
                  ) : rank > 1 ? (
                    <span className="rounded border border-accent-red/40 bg-surface/85 px-1 text-[8px] font-semibold leading-tight text-accent-red sm:text-[9px]">#{rank}</span>
                  ) : null}
                </div>
                <div className="flex items-center justify-center sm:justify-start">{metric}</div>
              </button>
            )
          })}
        </div>
      </div>
      <div className="space-y-2.5 border-t border-subtle pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-ink-secondary"><strong className="font-mono text-ink">{monShort} {os.selectedCalDay}, {os.calYear}</strong></span>
            {selSpend > 0 && selIncome <= selSpend ? (
              <span className="rounded badge-red px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums">{selRank ? `#${selRank} Expense · ` : "Expense · "}-{formatHkdInt(selSpend)}</span>
            ) : selIncome > 0 ? (
              <span className="rounded badge-green px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums">Income · +{formatHkdInt(selIncome)}</span>
            ) : null}
          </div>
          {selTxs.length ? (
            <button type="button" className="cursor-pointer font-mono text-[11px] text-accent-blue hover:underline" onClick={jumpToTx}>View in Transactions →</button>
          ) : null}
        </div>
        <div className="space-y-1.5 text-xs">
          {!selTxs.length && !selEvents.filter((ev) => ev.kind !== "invest").length ? (
            <div className="rounded-lg border border-subtle bg-canvas px-3 py-2.5 text-ink-subtle">No expenses or scheduled events on this day.</div>
          ) : (
            <>
              {selTxs.map((tx) => {
                const meta = categoryMeta(tx.category)
                return (
                  <button
                    key={tx.id}
                    type="button"
                    className="flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg border border-subtle bg-canvas px-3 py-2 transition-colors hover:bg-elevated/60"
                    onClick={() => os.setTxDrawerId(tx.id)}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md", meta.badge)}>
                        <CategoryIcon name={tx.category} className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 text-left">
                        <div className="truncate font-medium text-ink-body">{tx.description}</div>
                        <div className="truncate font-mono text-[10px] text-ink-subtle">{tx.category} · {tx.source}</div>
                      </div>
                    </div>
                    <span className={cn("shrink-0 font-mono text-[11px] font-semibold tabular-nums", tx.amount < 0 ? "text-accent-red" : "text-accent-green")}>
                      {formatSignedHkdDec(tx.amount)}
                    </span>
                  </button>
                )
              })}
              {selEvents.filter((ev) => ev.kind !== "invest").map((ev, i) => (
                <div key={`${ev.title}-${i}`} className="flex items-center justify-between gap-2 rounded-lg border border-subtle bg-canvas px-3 py-2">
                  <span className="flex min-w-0 items-center gap-2 truncate font-medium text-ink-body">
                    <span className={cn("h-2 w-2 shrink-0 rounded-full", DOT[ev.color] || "bg-accent-blue")} />
                    <span className="truncate">{ev.title}</span>
                  </span>
                  <span className={cn("shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums", ev.badge || "badge-blue")}>{ev.amount}</span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
