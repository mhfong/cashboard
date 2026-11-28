import { useMemo, useState } from "react"
import { useNavigate } from "react-router"
import { formatMonthYear, parseIsoDate, toIsoDate } from "@/os/format.ts"
import { getCardStatementDue } from "@/os/logic.ts"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

export function FinancialCalendar() {
  const navigate = useNavigate()
  const os = useOs()
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState("")
  const today = parseIsoDate(os.todayISO)
  const selectedIso = toIsoDate(new Date(os.calYear, os.calMonth, os.selectedCalDay))

  const events = useMemo(() => {
    const map = new Map<string, { spend: number; labels: string[] }>()
    const add = (iso: string, label: string, spend = 0) => {
      const cur = map.get(iso) ?? { spend: 0, labels: [] }
      cur.spend += spend
      cur.labels.push(label)
      map.set(iso, cur)
    }
    for (const tx of os.transactions) add(tx.date, tx.description, tx.amount < 0 ? Math.abs(tx.amount) : 0)
    for (const bill of os.bills) add(bill.dueDate, bill.name, bill.amount)
    for (const card of os.creditCards) {
      add(card.dueDate, `${card.name} due`, getCardStatementDue(card))
      add(card.statementDate, `${card.name} statement`)
    }
    for (const m of os.milestones) add(m.date, m.title)
    return map
  }, [os.transactions, os.bills, os.creditCards, os.milestones])

  const first = new Date(os.calYear, os.calMonth, 1)
  const startPad = first.getDay()
  const daysInMonth = new Date(os.calYear, os.calMonth + 1, 0).getDate()
  const cells: { day: number | null; iso: string }[] = []
  for (let i = 0; i < startPad; i += 1) cells.push({ day: null, iso: "" })
  for (let d = 1; d <= daysInMonth; d += 1) cells.push({ day: d, iso: toIsoDate(new Date(os.calYear, os.calMonth, d)) })

  const selected = events.get(selectedIso)
  const isTodayMonth = today.getFullYear() === os.calYear && today.getMonth() === os.calMonth

  function shift(delta: number) {
    const next = new Date(os.calYear, os.calMonth + delta, 1)
    os.setCalYear(next.getFullYear())
    os.setCalMonth(next.getMonth())
    os.setSelectedCalDay(1)
  }

  return (
    <section id="financial-calendar-section" className="init-reveal saas-card flex flex-col justify-between gap-3.5 p-4 sm:p-5" style={{ animationDelay: "0.54s" }}>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
          <h2 className="text-sm font-semibold text-white">Financial Calendar</h2>
          <div className="flex items-center gap-1.5 font-mono text-xs">
            <button type="button" aria-label="Previous Month" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2 py-1 text-[#94a3b8] hover:text-white" onClick={() => shift(-1)}>‹</button>
            <span className="min-w-[116px] rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-center font-semibold text-white">{formatMonthYear(os.calYear, os.calMonth)}</span>
            <button type="button" aria-label="Next Month" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2 py-1 text-[#94a3b8] hover:text-white" onClick={() => shift(1)}>›</button>
            <button type="button" className="cursor-pointer rounded-lg border border-subtle bg-surface px-2 py-1 text-accent-orange" onClick={() => { os.setCalYear(today.getFullYear()); os.setCalMonth(today.getMonth()); os.setSelectedCalDay(today.getDate()) }}>Today</button>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1 text-center font-mono text-[10px] tracking-wider text-[#64748b] uppercase sm:gap-1.5">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d}>{d}</div>)}
        </div>
        <div className="mt-1.5 grid grid-cols-7 gap-1 font-mono text-xs sm:gap-1.5">
          {cells.map((cell, i) => {
            if (!cell.day) return <div key={`e-${i}`} className="min-h-[44px]" />
            const info = events.get(cell.iso)
            const large = (info?.spend ?? 0) >= 2000
            const selectedDay = cell.day === os.selectedCalDay
            const isToday = isTodayMonth && cell.day === today.getDate()
            return (
              <button
                key={cell.iso}
                type="button"
                className={cn(
                  "min-h-[44px] rounded-lg border px-1 py-1 text-left transition-colors",
                  selectedDay ? "border-accent-orange bg-elevated text-white" : "border-subtle bg-canvas text-[#94a3b8] hover:border-strong hover:text-white",
                  large && !selectedDay && "border-accent-red/40"
                )}
                onClick={() => os.setSelectedCalDay(cell.day!)}
              >
                <div className="flex items-center justify-between">
                  <span className={cn("text-[11px]", isToday && "font-bold text-accent-orange")}>{cell.day}</span>
                  {info ? <span className={cn("h-1.5 w-1.5 rounded-full", large ? "bg-accent-red" : "bg-accent-blue")} /> : null}
                </div>
              </button>
            )
          })}
        </div>
      </div>
      <div className="space-y-2.5 border-t border-subtle pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[#94a3b8]"><strong className="font-mono text-white">{selectedIso}</strong></span>
            {selected?.spend ? <span className="rounded badge-red px-2 py-0.5 font-mono text-[10px] tabular-nums">HK$ {Math.round(selected.spend).toLocaleString()}</span> : null}
          </div>
          <div className="flex items-center gap-3">
            {selected ? (
              <button type="button" className="cursor-pointer font-mono text-[11px] text-accent-blue hover:underline" onClick={() => { os.setTxDateStart(selectedIso); os.setTxDateEnd(""); navigate("/transactions") }}>View in Transactions →</button>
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
              os.setMilestones((prev) => [...prev, { id: `ms-${Date.now()}`, date: selectedIso, title: title.trim() }])
              setTitle("")
              setAdding(false)
              os.toast("Milestone added", title.trim(), "badge-orange")
            }}
          >
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Milestone title" className="flex-1 rounded-lg border border-subtle bg-canvas px-3 py-1.5 text-xs text-white focus:border-strong focus:outline-none" />
            <button type="submit" className="cursor-pointer rounded-lg bg-accent-orange px-3 py-1.5 text-xs font-semibold text-[#13151a]">Save</button>
          </form>
        ) : null}
        <div className="space-y-1.5 text-xs">
          {(selected?.labels ?? []).length === 0 ? (
            <div className="rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-[#64748b]">No activity on this day</div>
          ) : (
            selected?.labels.map((label) => (
              <div key={label} className="rounded-lg border border-subtle bg-canvas px-3 py-2 text-[#e2e8f0]">{label}</div>
            ))
          )}
        </div>
      </div>
    </section>
  )
}
