import { Candlestick } from "@/components/charts/Candlestick.tsx"
import { KpiCard } from "@/components/dashboard/KpiCard.tsx"
import { QuickAddCard } from "@/components/dashboard/QuickAddCard.tsx"
import { PageHeading } from "@/components/ledger/PageTitle.tsx"
import { TransactionTable } from "@/components/ledger/TransactionTable.tsx"
import { useLedger } from "@/components/ledger/ledger-state.tsx"
import { KPI_SERIES, SAMPLE_CANDLES } from "@/data/sample.ts"

export function DashboardPage() {
  const { transactions } = useLedger()

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_332px]">
      <section>
        <PageHeading
          title="Live Overview"
          detail="Sample figures for layout only. Nothing here moves money."
        />
        <div className="grid gap-4 md:grid-cols-3">
          <KpiCard
            label="Total Balance"
            value="HK$ 1,450,200"
            change={2.4}
            changeLabel="+2.4%"
            series={KPI_SERIES.balance}
          />
          <KpiCard
            label="This Month Spending"
            value="HK$ 24,500"
            change={-1.2}
            changeLabel="−1.2%"
            series={KPI_SERIES.spending}
            delay={0.06}
          />
          <KpiCard
            label="Investment Today PnL"
            value="HK$ 8,200"
            change={5.1}
            changeLabel="+5.1%"
            series={KPI_SERIES.pnl}
            delay={0.12}
          />
        </div>
        <h2 className="mt-8 mb-4 text-lg font-medium text-white">
          Recent Transactions
        </h2>
        <TransactionTable rows={transactions.slice(0, 5)} />
      </section>
      <aside className="flex flex-col gap-4">
        <QuickAddCard />
        <section className="ledger-card p-4">
          <p className="mb-2 text-xs text-muted-foreground">Sample session</p>
          <Candlestick candles={SAMPLE_CANDLES} />
        </section>
      </aside>
    </div>
  )
}
