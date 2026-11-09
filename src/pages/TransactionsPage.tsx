import { useMemo, useState } from "react"
import { PageHeading } from "@/components/ledger/PageTitle.tsx"
import { TransactionTable } from "@/components/ledger/TransactionTable.tsx"
import { useLedger } from "@/components/ledger/ledger-state.tsx"
import { Input } from "@/components/ui/input.tsx"
import { filterTransactions } from "@/lib/money.ts"

export function TransactionsPage() {
  const { transactions } = useLedger()
  const [query, setQuery] = useState("")
  const rows = useMemo(
    () => filterTransactions(transactions, query),
    [transactions, query]
  )

  return (
    <section>
      <PageHeading
        title="Transactions"
        detail="Sample ledger rows. Search stays in this browser tab."
      />
      <div className="mb-4 max-w-sm">
        <Input
          type="search"
          role="searchbox"
          aria-label="Search transactions"
          value={query}
          placeholder="Search description or category"
          onChange={(event) => setQuery(event.target.value)}
          className="h-11 rounded-xl border-white/10 bg-black/25"
        />
      </div>
      <TransactionTable rows={rows} />
    </section>
  )
}
