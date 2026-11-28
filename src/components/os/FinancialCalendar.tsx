import { useMemo, useState, type CSSProperties } from "react"
import { useNavigate } from "react-router"
import { formatCompactCalendarHkd, formatHkdInt, formatMonthYear, formatSignedHkdDec, parseIsoDate, toIsoDate } from "@/os/format.ts"
import { categoryMeta, getCardBorrowDate, getCardStatementDue } from "@/os/logic.ts"
import { CategoryIcon } from "@/os/BrandMark.tsx"
import { useOs } from "@/os/store.tsx"
import type { CalMilestone, Transaction } from "@/os/types.ts"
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
const BADGE: Record<string, string> = {
  amber: "badge-amber",
  green: "badge-green",
  purple: "badge-purple",
  blue: "badge-blue",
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
    const dt = parseIsoDate(tx.date)
    if (dt.getFullYear() !== year || dt.getMonth() !== month) return
    const d = dt.getDate()
    txByDay[d] = [...(txByDay[d] ?? []), tx]
    const amt = Number(tx.amount) || 0
    if (amt < 0 && tx.category !== "Investments" && tx.category !== "Credit Payment") {
      spendByDay[d] = (spendByDay[d] || 0) + Math.abs(amt)
    } else if (amt < 0 && tx.category === "Investments") {
      addEv(tx.date, { title: tx.description, amount: formatSignedHkdDec(amt), color: "blue", badge: "badge-blue", kind: "invest" })
    } else if (amt > 0) {
      incomeByDay[d] = (incomeByDay[d] || 0) + amt
    }
  })
  os.creditCards.forEach((c) => {
    const stmtDue = getCardStatementDue(c)
    addEv(c.statementDate, { title: `${c.name} Statement Cut`, amount: formatHkdInt(stmtDue), color: "blue", badge: "badge-blue", kind: "statement" })
    addEv(c.dueDate, { title: `${c.name} Payment Due`, amount: `-${formatHkdInt(stmtDue)}`, color: "amber", badge: "badge-amber", kind: "due" })
    const bDate = getCardBorrowDate(c)
    if (bDate) {
      addEv(bDate, { title: `${c.name} Borrow Window`, amount: formatHkdInt(c.maxBorrowCredit), color: "purple", badge: "badge-purple", kind: "borrow" })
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
  addEv(`${year}-${String(month + 1).padStart(2, "0")}-28`, {
    title: "Monthly Salary Direct Credit",
    amount: "+HK$ 58,000",
    color: "green",
    badge: "badge-green",
    kind: "income",
  })
  Object.entries(os.customMilestones).forEach(([iso, list]) => {
    list.forEach((m) => addEv(iso, m))
  })
  return { eventsMap, spendByDay, incomeByDay, txByDay }
}

export function FinancialCalendar() {
  const navigate = useNavigate()
  const os = useOs()
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState("")
  const [amount, setAmount] = useState("")
  const [color, setColor] = useState("blue")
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
    if (sAmt > 0) spendDays.push({ day: d, amount: sAmt })
    if (sAmt > maxSpend) maxSpend = sAmt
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
    os.setTxSearch("")
    os.setTxDateStart(selectedIso)
    os.setTxDateEnd(selectedIso)
    navigate("/transactions")
  }

  return (
    <section id="financial-calendar-section" className="init-reveal saas-card flex flex-col justify-between gap-3.5 p-4 sm:p-5" style={{ animationDelay: "0.54s" }}>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
          <h2 className="text-sm font-semibold text-white">Financial Calendar</h2>
          <div className="flex items-center gap-1.5 font-mono text-xs">
            <button type="button" aria-label="Previous Month" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2 py-1 text-[#94a3b8] hover:bg-[#2c3140] hover:text-white" onClick={() => shift(-1)}>‹</button>
            <span className="min-w-[116px] rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-center font-semibold text-white">{formatMonthYear(os.calYear, os.calMonth)}</span>
            <button type="button" aria-label="Next Month" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2 py-1 text-[#94a3b8] hover:bg-[#2c3140] hover:text-white" onClick={() => shift(1)}>›</button>
            <button type="button" title="Jump to Today" className="cursor-pointer rounded-lg border border-subtle bg-surface px-2 py-1 text-accent-orange hover:bg-elevated" onClick={() => { os.setCalYear(today.getFullYear()); os.setCalMonth(today.getMonth()); os.setSelectedCalDay(today.getDate()) }}>Today</button>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1 text-center font-mono text-[10px] tracking-wider text-[#64748b] uppercase sm:gap-1.5">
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
            const isToday = os.calYear === 2026 && os.calMonth === 10 && d === 23
            let cellBg = "bg-canvas hover:bg-surface border-subtle text-[#94a3b8]"
            let cellStyle: CSSProperties = {}
            let metric: React.ReactNode = <span className="h-3.5" />
            if (spend > 0 && net <= 0) {
              const ratio = maxSpend > 0 ? Math.min(1, spend / maxSpend) : 0.5
              const intensity = Math.pow(ratio, 0.78)
              const bgAlpha = (0.08 + intensity * 0.60).toFixed(3)
              const borderAlpha = (0.24 + intensity * 0.72).toFixed(3)
              const glowAlpha = (intensity * 0.34).toFixed(3)
              cellStyle = {
                backgroundColor: `rgba(240,113,120,${bgAlpha})`,
                borderColor: isSelected ? "#e2e8f0" : `rgba(240,113,120,${borderAlpha})`,
                ...(intensity >= 0.45 ? { boxShadow: `0 0 12px rgba(240,113,120,${glowAlpha}), inset 0 0 12px rgba(240,113,120,${(intensity * 0.20).toFixed(3)})` } : {}),
              }
              cellBg = isSelected ? "text-white ring-1 ring-white/80" : (intensity >= 0.55 ? "text-white hover:brightness-110" : "text-[#e2e8f0] hover:brightness-110")
              metric = (
                <span className={cn("max-w-full truncate text-[9px] leading-none tabular-nums sm:text-[11px]", intensity >= 0.55 ? "font-bold text-white" : "font-semibold text-accent-red")}>
                  {formatCompactCalendarHkd(spend, "-")}
                </span>
              )
            } else if (income > 0 && net > 0) {
              const ratio = maxIncome > 0 ? Math.min(1, income / maxIncome) : 0.5
              const intensity = Math.pow(ratio, 0.78)
              const bgAlpha = (0.08 + intensity * 0.56).toFixed(3)
              const borderAlpha = (0.24 + intensity * 0.72).toFixed(3)
              const glowAlpha = (intensity * 0.32).toFixed(3)
              cellStyle = {
                backgroundColor: `rgba(104,211,145,${bgAlpha})`,
                borderColor: isSelected ? "#e2e8f0" : `rgba(104,211,145,${borderAlpha})`,
                ...(intensity >= 0.45 ? { boxShadow: `0 0 12px rgba(104,211,145,${glowAlpha}), inset 0 0 12px rgba(104,211,145,${(intensity * 0.20).toFixed(3)})` } : {}),
              }
              cellBg = isSelected ? "text-white ring-1 ring-white/80" : (intensity >= 0.55 ? "text-white hover:brightness-110" : "text-[#e2e8f0] hover:brightness-110")
              metric = (
                <span className={cn("max-w-full truncate text-[9px] leading-none tabular-nums sm:text-[11px]", intensity >= 0.55 ? "font-bold text-white" : "font-semibold text-accent-green")}>
                  {formatCompactCalendarHkd(income, "+")}
                </span>
              )
            } else if (isSelected) {
              cellBg = "bg-elevated border-strong text-white"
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
                    <span className="rounded border border-accent-red/70 bg-chrome/85 px-1 text-[8px] font-bold leading-tight text-accent-red sm:text-[9px]">#1</span>
                  ) : rank > 1 ? (
                    <span className="rounded border border-accent-red/40 bg-chrome/75 px-1 text-[8px] font-semibold leading-tight text-accent-red sm:text-[9px]">#{rank}</span>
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
            <span className="text-[#94a3b8]"><strong className="font-mono text-white">{monShort} {os.selectedCalDay}, {os.calYear}</strong></span>
            {selSpend > 0 && selIncome <= selSpend ? (
              <span className="rounded badge-red px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums">{selRank ? `#${selRank} Expense · ` : "Expense · "}-{formatHkdInt(selSpend)}</span>
            ) : selIncome > 0 ? (
              <span className="rounded badge-green px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums">Income · +{formatHkdInt(selIncome)}</span>
            ) : null}
          </div>
          <div className="flex items-center gap-3">
            {selTxs.length ? (
              <button type="button" className="cursor-pointer font-mono text-[11px] text-accent-blue hover:underline" onClick={jumpToTx}>View in Transactions →</button>
            ) : null}
            <button type="button" className="cursor-pointer font-mono text-[11px] text-accent-orange hover:underline" onClick={() => setAdding((v) => !v)}>+ Add Milestone</button>
          </div>
        </div>
        {adding ? (
          <form
            className="flex flex-wrap items-center gap-2 sm:flex-nowrap"
            onSubmit={(e) => {
              e.preventDefault()
              if (!title.trim()) return
              const badge = BADGE[color] || "badge-blue"
              const next: CalMilestone = { title: title.trim(), amount: amount.trim() || "Milestone", color, badge }
              os.setCustomMilestones((prev) => ({ ...prev, [selectedIso]: [...(prev[selectedIso] ?? []), next] }))
              setTitle("")
              setAmount("")
              setAdding(false)
              os.toast("Milestone Added", `${title.trim()} on ${selectedIso}`, badge)
            }}
          >
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Milestone title (e.g., Tax reserve)..." className="min-w-[140px] flex-1 rounded-lg border border-strong bg-canvas px-2.5 py-1.5 text-xs text-white placeholder-[#64748b] focus:outline-none" />
            <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="HK$ 5,000" className="w-24 rounded-lg border border-strong bg-canvas px-2.5 py-1.5 font-mono text-xs text-white placeholder-[#64748b] focus:outline-none" />
            <select value={color} onChange={(e) => setColor(e.target.value)} className="rounded-lg border border-strong bg-canvas px-2 py-1.5 text-xs text-white focus:outline-none">
              <option value="amber">Due</option>
              <option value="green">Income</option>
              <option value="purple">Borrow</option>
              <option value="blue">Note</option>
            </select>
            <button type="submit" className="cursor-pointer rounded-lg bg-accent-orange px-3 py-1.5 text-xs font-semibold text-[#13151a]">Save</button>
          </form>
        ) : null}
        <div className="space-y-1.5 text-xs">
          {!selTxs.length && !selEvents.filter((ev) => ev.kind !== "invest").length ? (
            <div className="rounded-lg border border-subtle bg-canvas px-3 py-2.5 text-[#64748b]">No expenses or scheduled events on this day.</div>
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
                        <div className="truncate font-medium text-[#e2e8f0]">{tx.description}</div>
                        <div className="truncate font-mono text-[10px] text-[#64748b]">{tx.category} · {tx.source}</div>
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
                  <span className="flex min-w-0 items-center gap-2 truncate font-medium text-[#e2e8f0]">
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
