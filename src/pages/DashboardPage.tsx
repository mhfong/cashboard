import { useSearchParams } from "react-router"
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
import { buildDashboardSummary } from "@/lib/dashboard.ts"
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
  const view = readDashboardView(params.get("view"))
  const latest = summary.months[summary.months.length - 1]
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
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <PanelSkeleton className="col-span-2 h-36" />
          <PanelSkeleton className="col-span-2 h-36" />
          <PanelSkeleton className="h-28" />
          <PanelSkeleton className="h-28" />
          <PanelSkeleton className="h-28" />
          <PanelSkeleton className="h-28" />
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
      {view === "ready" ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <div className="col-span-2">
            <KpiCard
              emphasis
              label="Net Cash Flow"
              amount={summary.averageSaving.amount}
              change={summary.averageSaving.change}
              note="Three-month average of income minus expense, compared with the three months before."
            />
          </div>
          <div className="col-span-2">
            <StatusCard
              emphasis
              label="Cash Flow Status"
              status={summary.cashFlow}
              detail={statusDetail}
              note={
                latest
                  ? `${summary.cashFlowMonth} income ${formatHkd(latest.income, { digits: 0 })}, expense ${formatHkd(latest.expense, { digits: 0 })}.`
                  : statusDetail
              }
              delay={0.05}
            />
          </div>
          <KpiCard
            label="Total Balance"
            amount={summary.balance.amount}
            change={summary.balance.change}
            note={`Prior sample balance ${formatHkd(TOTAL_BALANCE.prior, { digits: 0 })}.`}
            delay={0.1}
          />
          <KpiCard
            label="Total Cash"
            amount={summary.cash.amount}
            change={summary.cash.change}
            note={`Saving-account cash only. Prior sample ${formatHkd(TOTAL_CASH.prior, { digits: 0 })}, investment excluded.`}
            delay={0.14}
          />
          <KpiCard
            label="Total Loan"
            amount={summary.loan.amount}
            change={summary.loan.change}
            note="Sum of unpaid sample card bills: ···· 4242, ···· 1881, and ···· 3301."
            delay={0.18}
          />
          <KpiCard
            label="Average Expense"
            amount={summary.averageExpense.amount}
            change={summary.averageExpense.change}
            note="Mean expense across the last three sample months, compared with the three before."
            delay={0.22}
          />
        </div>
      ) : null}
      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <IncomeExpenseChart months={months} view={view} delay={0.3} />
        <ExpensePieChart categories={categories} view={view} delay={0.36} />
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
