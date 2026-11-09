import { ExpensePieChart } from "@/components/charts/ExpensePieChart.tsx"
import { IncomeExpenseChart } from "@/components/charts/IncomeExpenseChart.tsx"
import { CreditTimeline } from "@/components/dashboard/CreditTimeline.tsx"
import { KpiCard } from "@/components/dashboard/KpiCard.tsx"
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
import { buildDashboardSummary, formatSignedPercent } from "@/lib/dashboard.ts"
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
  const statusDetail =
    summary.cashFlow === "At Risk"
      ? `${summary.cashFlowMonth} expense is above income`
      : `${summary.cashFlowMonth} expense is within income`

  return (
    <section>
      <PageHeading
        title="Dashboard"
        detail="Sample figures for layout only. Nothing here moves money."
      />
      <div className="grid gap-4 md:grid-cols-3">
        <KpiCard
          label="Total Balance"
          value={formatHkd(summary.balance.amount, { digits: 0 })}
          change={summary.balance.change}
          changeLabel={formatSignedPercent(summary.balance.change)}
        />
        <KpiCard
          label="Total Cash"
          value={formatHkd(summary.cash.amount, { digits: 0 })}
          change={summary.cash.change}
          changeLabel={formatSignedPercent(summary.cash.change)}
          delay={0.04}
        />
        <KpiCard
          label="Total Loan"
          value={formatHkd(summary.loan.amount, { digits: 0 })}
          change={summary.loan.change}
          changeLabel={formatSignedPercent(summary.loan.change)}
          delay={0.08}
        />
        <StatusCard
          label="Cash Flow Status"
          status={summary.cashFlow}
          detail={statusDetail}
          delay={0.12}
        />
        <KpiCard
          label="Average Expense"
          value={formatHkd(summary.averageExpense.amount, { digits: 0 })}
          change={summary.averageExpense.change}
          changeLabel={formatSignedPercent(summary.averageExpense.change)}
          delay={0.16}
        />
        <KpiCard
          label="Average Saving"
          value={formatHkd(summary.averageSaving.amount, { digits: 0 })}
          change={summary.averageSaving.change}
          changeLabel={formatSignedPercent(summary.averageSaving.change)}
          delay={0.2}
        />
      </div>
      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <IncomeExpenseChart months={summary.months} />
        <ExpensePieChart categories={summary.categories} />
      </div>
      <div className="mt-6">
        <CreditTimeline past={summary.past} upcoming={summary.upcoming} />
      </div>
    </section>
  )
}
