import { useMemo } from "react"
import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { AlignedReminderBanner } from "@/components/os/AlignedReminderBanner.tsx"
import { CategoryBreakdown } from "@/components/os/CategoryBreakdown.tsx"
import { CategoryBudgetModal } from "@/components/os/CategoryBudgetModal.tsx"
import { ComboChart, type ComboForecastPoint } from "@/components/os/ComboChart.tsx"
import { FinancialCalendar } from "@/components/os/FinancialCalendar.tsx"
import { KpiSparkline } from "@/components/os/KpiSparkline.tsx"
import { SavingsProjection } from "@/components/os/SavingsProjection.tsx"
import { CountUp } from "@/os/CountUp.tsx"
import { useAppearance } from "@/os/appearance.ts"
import { SovereignCrest } from "@/os/BrandMark.tsx"
import { comboLabelToYearMonth, formatHkdInt, yearMonthToComboLabel } from "@/os/format.ts"
import { computeKpiDeltas, currentMonthExpense, pctDelta } from "@/os/logic.ts"
import { useOs } from "@/os/store.tsx"
import type { KpiId, KpiValues } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

const KPI_META: Record<
  KpiId,
  {
    label: string
    badge: string
    tone: string
    iconColor: string
    ringA: string
    ringB: string
    ringGlow: string
    icon: string
    valueKey: keyof KpiValues
    valueClass?: string
  }
> = {
  "net-balance": {
    label: "Net Balance",
    badge: "badge-slate",
    tone: "card-tone-titanium",
    iconColor: "text-[var(--kpi-net-a)]",
    ringA: "var(--kpi-net-a)",
    ringB: "var(--kpi-net-b)",
    ringGlow: "var(--kpi-net-glow)",
    valueKey: "netBalance",
    icon: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5" /><path d="M16 14h.01" /><rect x="14" y="11.5" width="7" height="5" rx="1.5" />',
  },
  "cash-flow": {
    label: "Cash Flow",
    badge: "badge-green",
    tone: "card-tone-green",
    iconColor: "text-accent-green",
    ringA: "var(--accent-green)",
    ringB: "var(--accent-emerald)",
    ringGlow: "color-mix(in srgb, var(--accent-green) 42%, transparent)",
    valueKey: "totalCash",
    icon: '<rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" />',
  },
  "monthly-loan": {
    label: "Total Debt",
    badge: "badge-amber",
    tone: "card-tone-amber",
    iconColor: "text-accent-amber",
    ringA: "var(--accent-amber)",
    ringB: "var(--accent-orange)",
    ringGlow: "color-mix(in srgb, var(--accent-amber) 42%, transparent)",
    valueKey: "totalDebt",
    valueClass: "text-accent-red",
    icon: '<rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /><path d="M7 15h4" />',
  },
  "investment-balance": {
    label: "Investment Balance",
    badge: "badge-cyan",
    tone: "card-tone-cyan",
    iconColor: "text-accent-cyan",
    ringA: "var(--accent-cyan)",
    ringB: "var(--accent-blue)",
    ringGlow: "color-mix(in srgb, var(--accent-cyan) 42%, transparent)",
    valueKey: "investmentBalance",
    icon: '<path d="M12 16v5"/><path d="M16 14v7"/><path d="M20 10v11"/><path d="m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15"/><path d="M4 18v3"/><path d="M8 14v7"/>',
  },
  "monthly-saving": {
    label: "Avg Monthly Saving",
    badge: "badge-purple",
    tone: "card-tone-purple",
    iconColor: "text-accent-purple",
    ringA: "var(--accent-purple)",
    ringB: "var(--accent-pink)",
    ringGlow: "color-mix(in srgb, var(--accent-purple) 42%, transparent)",
    valueKey: "monthlySaving",
    valueClass: "text-accent-green",
    icon: '<path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z" /><path d="M2 9v1c0 1.1.9 2 2 2h1" />',
  },
  "monthly-expense": {
    label: "Avg Monthly Expense",
    badge: "badge-red",
    tone: "card-tone-red",
    iconColor: "text-accent-red",
    ringA: "var(--accent-red)",
    ringB: "var(--accent-pink)",
    ringGlow: "color-mix(in srgb, var(--accent-red) 42%, transparent)",
    valueKey: "monthlyExpense",
    valueClass: "text-accent-red",
    icon: '<rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /><line x1="6" y1="15" x2="10" y2="15" />',
  },
}

function cumulativeSeries(endValue: number, deltas: readonly number[], scale = 1): number[] {
  const scaled = deltas.map((d) => d * scale)
  const start = endValue - scaled.reduce((acc, v) => acc + v, 0)
  return scaled.reduce<number[]>((acc, delta) => {
    const prev = acc.length > 0 ? acc[acc.length - 1]! : start
    return [...acc, prev + delta]
  }, [])
}

export function DashboardPage() {
  const os = useOs()
  const isLight = useAppearance().mode === "light"
  const selectedComboLabel = yearMonthToComboLabel(os.catMonthlyHistory[os.catMonthIndex]?.key ?? "")
  const kpiDeltas = computeKpiDeltas(os.kpis, os.transactions, os.todayISO)
  const proj = os.projection
  const curMonthExp = useMemo(
    () => currentMonthExpense(os.transactions, os.todayISO),
    [os.transactions, os.todayISO]
  )

  const sparklineByKpi = useMemo<Record<KpiId, number[]>>(() => {
    const tail = os.monthlySeries.slice(-7)
    const expenses = tail.map((pt) => pt.expense)
    const savings = tail.map((pt) => pt.income - pt.expense)
    const netTrend = cumulativeSeries(os.kpis.netBalance, savings, 1)
    const cashTrend = cumulativeSeries(os.kpis.totalCash, savings, 0.45)
    const invBase = Math.max(1, os.kpis.investmentBalance)
    const invTrend = [0.89, 0.91, 0.9, 0.94, 0.96, 0.985, 1].map((mult) => Math.round(invBase * mult))
    const debtBase = Math.max(1, os.kpis.totalDebt)
    const debtTrend = tail.length >= 2
      ? tail.map((pt, i) => Math.round(debtBase * (0.86 + (i / (tail.length - 1)) * 0.14) + pt.expense * 0.12))
      : [debtBase * 0.94, debtBase]

    return {
      "net-balance": netTrend.length >= 2 ? netTrend : [os.kpis.netBalance * 0.95, os.kpis.netBalance],
      "cash-flow": cashTrend.length >= 2 ? cashTrend : [os.kpis.totalCash * 0.94, os.kpis.totalCash],
      "monthly-loan": debtTrend,
      "investment-balance": invTrend,
      "monthly-saving": savings.length >= 2 ? savings : [os.kpis.monthlySaving * 0.92, os.kpis.monthlySaving],
      "monthly-expense": expenses.length >= 2 ? expenses : [os.kpis.monthlyExpense, curMonthExp],
    }
  }, [curMonthExp, os.kpis, os.monthlySeries])

  const forecastPoints: ComboForecastPoint[] = useMemo(
    () =>
      proj.points.slice(0, 3).map((pt) => ({
        label: pt.label,
        income: pt.isCurrentMonth
          ? proj.eomPaceIncome
          : Math.round((proj.projectedMonthlyIncome + pt.bonusIncome) * 100) / 100,
        expense: pt.isCurrentMonth ? proj.eomPaceExpense : pt.behaviorExpense,
        bonusIncome: pt.bonusIncome,
        isBonusMonth: pt.isBonusMonth,
        seasonalFactor: pt.seasonalFactor,
      })),
    [proj.eomPaceExpense, proj.eomPaceIncome, proj.points, proj.projectedMonthlyIncome]
  )

  function selectPieMonth(label: string) {
    const key = comboLabelToYearMonth(label)
    if (!key) return
    const index = os.catMonthlyHistory.findIndex((month) => month.key === key)
    if (index < 0) return
    os.setCatMonthIndex(index)
  }

  return (
    <main className="mx-auto w-full max-w-[1540px] flex-1 space-y-5 p-4 pb-24 sm:p-6 lg:pb-6">
      <PageTitle />
      <AlignedReminderBanner variant="dashboard" animationDelay="0.04s" />

      <section className="grid grid-cols-2 items-stretch gap-3 sm:gap-4 lg:grid-cols-3" aria-label="KPI Cards">
        {os.kpiOrder.map((id, index) => {
          const meta = KPI_META[id]
          const delta =
            id === "monthly-saving"
              ? pctDelta(os.kpis.monthlySaving, proj.projectedMonthlySavingLimit)
              : id === "monthly-expense"
                ? pctDelta(curMonthExp, os.kpis.monthlyExpense)
                : kpiDeltas[id]
          const deltaLabel =
            id === "monthly-saving"
              ? "vs goal"
              : id === "monthly-expense"
                ? "vs avg"
                : "30d"
          const value = os.kpis[meta.valueKey]
          return (
            <div
              key={id}
              className={cn(
                "init-reveal saas-card kpi-card flex h-full min-h-[126px] flex-col justify-between p-3.5 sm:min-h-[138px] sm:p-5",
                meta.tone
              )}
              style={{ animationDelay: `${0.08 + index * 0.05}s` }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  {isLight && id === "net-balance" ? <SovereignCrest className="h-3.5 w-3.5" /> : null}
                  <span className="truncate text-[11px] font-medium text-ink-secondary sm:text-xs">{meta.label}</span>
                </div>
                <span
                  className={cn("kpi-icon-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-8 sm:w-8", meta.iconColor)}
                  style={{
                    ["--icon-ring-a" as string]: meta.ringA,
                    ["--icon-ring-b" as string]: meta.ringB,
                    ["--icon-ring-glow" as string]: meta.ringGlow,
                  }}
                  title={meta.label}
                >
                  <span className="kpi-icon-core">
                    <svg className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" dangerouslySetInnerHTML={{ __html: meta.icon }} />
                  </span>
                </span>
              </div>
              <div className="mt-3 sm:mt-4">
                <div className="flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <CountUp
                      value={value}
                      className={cn(
                        "block whitespace-nowrap font-mono text-base font-semibold leading-none tracking-tight tabular-nums sm:text-xl xl:text-[25px]",
                        meta.valueClass ?? "text-ink"
                      )}
                    />
                  </div>
                  <KpiSparkline values={sparklineByKpi[id]} color={meta.ringA} className="hidden xl:block" />
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-1.5 text-[11px] sm:mt-3 sm:gap-2 sm:text-xs">
                  {id === "monthly-saving" ? (
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-mono text-[10px] text-accent-green/90 tabular-nums">
                        Goal {formatHkdInt(proj.projectedMonthlySavingLimit)}
                      </span>
                      <span className={cn("shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums sm:px-2 sm:text-[11px]", delta.up ? "badge-green" : "badge-red")}>
                        {delta.up ? "▲" : "▼"} {delta.pct > 0 ? "+" : ""}{delta.pct}%
                      </span>
                    </div>
                  ) : id === "monthly-expense" ? (
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-mono text-[10px] text-accent-red/90 tabular-nums">
                        MTD {formatHkdInt(curMonthExp)}
                      </span>
                      <span className={cn("shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums sm:px-2 sm:text-[11px]", delta.pct <= 0 ? "badge-green" : "badge-red")}>
                        {delta.up ? "▲" : "▼"} {delta.pct > 0 ? "+" : ""}{delta.pct}%
                      </span>
                    </div>
                  ) : id === "monthly-loan" ? (
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-mono text-[10px] text-accent-red/90 tabular-nums">
                        Loan {formatHkdInt(os.kpis.totalLoan)}
                      </span>
                      <span className="badge-red shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums sm:px-2 sm:text-[11px]">
                        {os.kpis.totalDebt > 0 ? Math.round((os.kpis.totalLoan / os.kpis.totalDebt) * 1000) / 10 : 0}%
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className={cn("shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums sm:px-2 sm:text-[11px]", delta.up ? "badge-green" : "badge-red")}>
                        {delta.up ? "▲" : "▼"} {delta.pct > 0 ? "+" : ""}{delta.pct}%
                      </span>
                      <span className="truncate text-ink-subtle">{deltaLabel}</span>
                    </div>
                  )}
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
        selectedLabel={selectedComboLabel}
        onSelectMonth={selectPieMonth}
        todayISO={os.todayISO}
        goalExpense={proj.totalGoalExpense}
        limitExpense={proj.totalLimitExpense}
        forecastPoints={forecastPoints}
      />
      <CategoryBreakdown />
      <SavingsProjection />
      <FinancialCalendar />
      {os.budgetModal ? (
        <CategoryBudgetModal
          focusCategoryKey={os.budgetModal.focusCategoryKey}
          onClose={() => os.setBudgetModal(null)}
        />
      ) : null}
    </main>
  )
}
