import { useState } from "react"
import { useNavigate } from "react-router"
import { PageTitle } from "@/components/ledger/PageTitle.tsx"
import { CategoryBreakdown } from "@/components/os/CategoryBreakdown.tsx"
import { ComboChart } from "@/components/os/ComboChart.tsx"
import { FinancialCalendar } from "@/components/os/FinancialCalendar.tsx"
import { CountUp } from "@/os/CountUp.tsx"
import { KPI_DELTAS } from "@/os/dummy.ts"
import { formatHkdInt } from "@/os/format.ts"
import { dueHint } from "@/os/logic.ts"
import { useOs } from "@/os/store.tsx"
import type { KpiId, KpiValues } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

const KPI_META: Record<KpiId, { label: string; badge: string; icon: string; valueKey: keyof KpiValues }> = {
  "net-balance": { label: "Net Balance", badge: "badge-orange", valueKey: "netBalance", icon: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5" /><path d="M16 14h.01" /><rect x="14" y="11.5" width="7" height="5" rx="1.5" />' },
  "cash-flow": { label: "Cash Flow", badge: "badge-green", valueKey: "cashFlow", icon: '<rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" />' },
  "monthly-loan": { label: "Monthly Loan", badge: "badge-amber", valueKey: "monthlyLoan", icon: '<rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /><path d="M7 15h4" />' },
  "investment-balance": { label: "Investment Balance", badge: "badge-cyan", valueKey: "investmentBalance", icon: '<path d="M12 16v5"/><path d="M16 14v7"/><path d="M20 10v11"/><path d="m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15"/><path d="M4 18v3"/><path d="M8 14v7"/>' },
  "monthly-saving": { label: "Monthly Saving", badge: "badge-purple", valueKey: "monthlySaving", icon: '<path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z" /><path d="M2 9v1c0 1.1.9 2 2 2h1" />' },
  "monthly-expense": { label: "Monthly Expense", badge: "badge-red", valueKey: "monthlyExpense", icon: '<rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /><line x1="6" y1="15" x2="10" y2="15" />' },
}

function Grip() {
  return (
    <svg className="kpi-grip h-3 w-3 shrink-0 text-[#64748b]" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <circle cx="5" cy="3.5" r="1.2" /><circle cx="11" cy="3.5" r="1.2" /><circle cx="5" cy="8" r="1.2" /><circle cx="11" cy="8" r="1.2" /><circle cx="5" cy="12.5" r="1.2" /><circle cx="11" cy="12.5" r="1.2" />
    </svg>
  )
}

export function DashboardPage() {
  const navigate = useNavigate()
  const os = useOs()
  const [dragId, setDragId] = useState<KpiId | null>(null)
  const [overId, setOverId] = useState<KpiId | null>(null)
  const isRisk = os.health.isAtRisk
  const next = os.health.nextAction
  const hint = dueHint(os.todayISO, next.dueDate)

  return (
    <main className={cn("mx-auto w-full max-w-[1540px] flex-1 space-y-5 p-4 pb-24 sm:p-6 lg:pb-6", os.layoutLocked && "layout-locked")}>
      <PageTitle />
      <section className={cn("init-reveal rounded-xl border p-4 transition-colors duration-300 sm:p-5", isRisk ? "border-[#f07178]/35 bg-[#f07178]/10" : "border-[#68d391]/30 bg-[#68d391]/10")} style={{ animationDelay: "0.04s" }}>
        <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
          <div className="flex items-start gap-3.5 sm:items-center">
            <button
              type="button"
              title="Click status icon to switch Healthy / At Risk (Preview)"
              aria-label="Switch Healthy or At Risk status"
              className={cn("relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-transform hover:scale-105 active:scale-95", isRisk ? "badge-red" : "badge-green")}
              onClick={os.toggleHealth}
            >
              <span className={cn("risk-ping absolute inset-0 rounded-xl border", isRisk ? "border-accent-red" : "border-accent-green")} />
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                {isRisk ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                )}
              </svg>
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("rounded px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wider uppercase", isRisk ? "badge-red" : "badge-green")}>
                  {isRisk ? "AT RISK · GUARDRAIL ALERT" : "HEALTHY · NEXT ACTION"}
                </span>
                <span className="font-mono text-[11px] text-[#94a3b8]">
                  Timeline Due: <strong className="text-white">{next.dueDate}</strong> ({hint})
                </span>
                <span className="hidden font-mono text-[10px] text-[#64748b] sm:inline">· Click icon to preview status</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#e2e8f0] sm:text-[13px]">
                {isRisk ? (
                  <>
                    Alert: <strong className="font-semibold text-accent-red">{os.health.reasons[0] || "Liquidity buffer check required"}</strong> · Next due: <strong className="text-white">{next.title}</strong> (<strong className="font-mono text-accent-red">{formatHkdInt(-Math.abs(next.amount))}</strong>).
                  </>
                ) : (
                  <>
                    Next Action: <strong className="font-semibold text-white">{next.title}</strong>
                    {next.amount > 0 ? (
                      <> (<strong className="font-mono text-accent-red">{formatHkdInt(-next.amount)}</strong>)</>
                    ) : null}{" "}
                    due <strong className="font-mono text-white">{next.dueDate}</strong> on the {next.lane} lane.
                  </>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            className={cn("shrink-0 cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold transition-colors hover:opacity-90", isRisk ? "badge-red" : "badge-green")}
            onClick={() => navigate("/billing")}
          >
            Inspect on Timeline ↓
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 items-stretch gap-3 sm:gap-4 lg:grid-cols-3" aria-label="Reorderable KPI Cards">
        {os.kpiOrder.map((id, index) => {
          const meta = KPI_META[id]
          const delta = KPI_DELTAS[id]
          const value = os.kpis[meta.valueKey]
          return (
            <div
              key={id}
              draggable={!os.layoutLocked}
              title={os.layoutLocked ? "Layout is locked — unlock from top bar to reorder" : "Drag to reposition card"}
              className={cn("init-reveal saas-card kpi-card flex h-full min-h-[126px] flex-col justify-between p-3.5 sm:min-h-[138px] sm:p-5", dragId === id && "kpi-dragging", overId === id && "kpi-drag-over")}
              style={{ animationDelay: `${0.08 + index * 0.05}s` }}
              onDragStart={() => { if (!os.layoutLocked) setDragId(id) }}
              onDragEnd={() => { setDragId(null); setOverId(null) }}
              onDragOver={(e) => { if (!os.layoutLocked && dragId && dragId !== id) { e.preventDefault(); setOverId(id) } }}
              onDrop={(e) => {
                e.preventDefault()
                if (dragId && dragId !== id) os.reorderKpis(dragId, id)
                setDragId(null)
                setOverId(null)
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Grip />
                  <span className="truncate text-[11px] font-medium text-[#94a3b8] sm:text-xs">{meta.label}</span>
                </div>
                <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-8 sm:w-8", meta.badge)} title={meta.label}>
                  <svg className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.85" dangerouslySetInnerHTML={{ __html: meta.icon }} />
                </span>
              </div>
              <div className="mt-3 sm:mt-4">
                <CountUp value={value} run={os.initKey} className="font-mono text-lg font-semibold leading-none tracking-tight text-white tabular-nums sm:text-2xl lg:text-[26px]" />
                <div className="mt-2.5 flex items-center gap-1.5 text-[11px] sm:mt-3 sm:gap-2 sm:text-xs">
                  <span className={cn("shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums sm:px-2 sm:text-[11px]", delta?.up ? "badge-green" : "badge-red")}>
                    {delta?.up ? "▲" : "▼"} {delta && delta.pct > 0 ? "+" : ""}{delta?.pct}%
                  </span>
                  <span className="truncate text-[#64748b]">vs 30d</span>
                </div>
              </div>
            </div>
          )
        })}
      </section>

      <ComboChart
        series={os.monthlySeries}
        range={os.comboRange}
        onRange={os.setComboRange}
        showBars={os.showComboBars}
        showLine={os.showComboLine}
        onToggleBars={() => os.setShowComboBars((v) => !v)}
        onToggleLine={() => os.setShowComboLine((v) => !v)}
        initKey={os.initKey}
      />
      <CategoryBreakdown />
      <FinancialCalendar />
    </main>
  )
}