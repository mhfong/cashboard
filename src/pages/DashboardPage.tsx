import { useState } from "react"
import { useSearchParams } from "react-router"
import { Activity, TrendingDown, TrendingUp, Wallet } from "lucide-react"
import { ExpensePieChart } from "@/components/charts/ExpensePieChart.tsx"
import { IncomeExpenseChart } from "@/components/charts/IncomeExpenseChart.tsx"
import { CreditTimeline } from "@/components/dashboard/CreditTimeline.tsx"
import { KpiCard } from "@/components/dashboard/KpiCard.tsx"
import {
  PanelEmpty,
  PanelSkeleton,
  readDashboardView,
} from "@/components/dashboard/panel-state.tsx"
import { StatusCard } from "@/components/dashboard/StatusCard.tsx"
import { PageHeading } from "@/components/ledger/PageTitle.tsx"
import {
  BILLS,
  CARD_TIMELINE,
  EXPENSE_CATEGORY_SHARES,
  MONTHLY_FLOW,
  PRIOR_CARD_LOAN,
  SAMPLE_AS_OF,
  TOTAL_BALANCE,
  TOTAL_CASH,
  UNPAID_CARD_BILLS,
} from "@/data/sample.ts"
import { buildDashboardSummary, periodAverages } from "@/lib/dashboard.ts"
import { formatHkd } from "@/lib/money.ts"

const summary = buildDashboardSummary({
  asOf: SAMPLE_AS_OF,
  balance: TOTAL_BALANCE,
  cash: TOTAL_CASH,
  unpaidCards: UNPAID_CARD_BILLS,
  priorLoan: PRIOR_CARD_LOAN,
  months: MONTHLY_FLOW,
  categoryShares: EXPENSE_CATEGORY_SHARES,
  bills: BILLS,
  cardEvents: CARD_TIMELINE,
})

export function DashboardPage() {
  const [params] = useSearchParams()
  const [alertOpen, setAlertOpen] = useState(true)
  const view = readDashboardView(params.get("view"))
  const latest = summary.months[summary.months.length - 1]
  const averages = periodAverages(summary.months)
  const netSeries = summary.months.map((month) => month.income - month.expense)
  const incomeSeries = summary.months.map((month) => month.income)
  const expenseSeries = summary.months.map((month) => month.expense)
  const statusDetail =
    summary.cashFlow === "At Risk"
      ? `${summary.cashFlowMonth} expense is above income`
      : `${summary.cashFlowMonth} expense is within income`
  const months = view === "empty" ? [] : summary.months
  const categories = view === "empty" ? [] : summary.categories
  const past = view === "empty" ? [] : summary.past
  const upcoming = view === "empty" ? [] : summary.upcoming

  return (
    <section>
      <PageHeading
        title="Dashboard"
        detail="Sample figures for layout only. Nothing here moves money."
      />
      {view === "loading" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <PanelSkeleton className="h-40" />
          <PanelSkeleton className="h-40" />
          <PanelSkeleton className="h-40" />
          <PanelSkeleton className="h-40" />
        </div>
      ) : null}
      {view === "empty" ? (
        <div className="ledger-card px-5">
          <PanelEmpty
            title="No data yet"
            detail="Balance, cash, and status will show here once this preview has sample months."
          />
        </div>
      ) : null}
      {view === "ready" && summary.cashFlow === "At Risk" && alertOpen ? (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-[#ecc46b]/30 bg-[#ecc46b]/10 px-4 py-3 text-sm text-[#ecc46b]">
          <p>
            Cash flow is At Risk. {summary.cashFlowMonth} expense is above income.
            Sample only.
          </p>
          <button type="button" className="shrink-0 text-xs" onClick={() => setAlertOpen(false)}>
            Dismiss
          </button>
        </div>
      ) : null}
      {view === "ready" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Net Cash Flow"
            amount={summary.averageSaving.amount}
            change={summary.averageSaving.change}
            note={`3-month average of income minus expense. Total cash ${formatHkd(summary.cash.amount, { digits: 0 })}. Balance ${formatHkd(summary.balance.amount, { digits: 0 })}.`}
            icon={<Wallet className="size-3.5" />}
            accent="#68d391"
            series={netSeries}
            detail="Last 3 months"
          />
          <KpiCard
            label="Average Income"
            amount={Math.round(averages.income)}
            change={averages.incomeChange}
            note="Mean income across the last three sample months."
            icon={<TrendingUp className="size-3.5" />}
            accent="#56d4c8"
            series={incomeSeries}
            detail="Last 3 months"
            delay={0.04}
          />
          <KpiCard
            label="Average Expense"
            amount={summary.averageExpense.amount}
            change={summary.averageExpense.change}
            note={`Mean expense across the last three sample months. Loan ${formatHkd(summary.loan.amount, { digits: 0 })}.`}
            icon={<TrendingDown className="size-3.5" />}
            accent="#e59960"
            series={expenseSeries}
            detail="Last 3 months"
            delay={0.08}
          />
          <StatusCard
            label="Cash Flow Status"
            status={summary.cashFlow}
            detail={statusDetail}
            note={
              latest
                ? `${summary.cashFlowMonth} income ${formatHkd(latest.income, { digits: 0 })}, expense ${formatHkd(latest.expense, { digits: 0 })}.`
                : statusDetail
            }
            icon={<Activity className="size-3.5" />}
            series={netSeries}
            delay={0.12}
          />
        </div>
      ) : null}
      <div className="mt-6 grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <IncomeExpenseChart months={months} view={view} delay={0.3} />
        </div>
        <div className="lg:col-span-5">
          <ExpensePieChart categories={categories} view={view} delay={0.36} />
        </div>
      </div>
      <div className="mt-6">
        <CreditTimeline
          past={past}
          upcoming={upcoming}
          asOf={SAMPLE_AS_OF}
          view={view}
          delay={0.42}
        />
      </div>
    </section>
  )
}
