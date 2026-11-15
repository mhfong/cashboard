import { useState } from "react"
import { PageHeading } from "@/components/ledger/PageTitle.tsx"
import { Badge } from "@/components/ui/badge.tsx"
import { Button } from "@/components/ui/button.tsx"
import { BILLS } from "@/data/sample.ts"

export function BillingPage() {
  const [notice, setNotice] = useState<string | null>(null)

  return (
    <section className="max-w-3xl">
      <PageHeading
        title="Billing"
        detail="Placeholder bills for the visual shell. This preview does not pay anyone."
      />
      <div className="grid gap-3">
        {BILLS.map((bill) => (
          <article
            key={bill.id}
            className="ledger-card flex min-w-0 items-center justify-between gap-3 px-4 py-4 sm:px-5"
          >
            <div>
              <h2 className="text-base font-medium text-white">{bill.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Due {bill.due}
              </p>
            </div>
            <div className="text-right">
              <p className="font-medium text-white tabular-nums">
                {bill.amount}
              </p>
              <Badge variant="outline" className="mt-1 border-white/10">
                {bill.status}
              </Badge>
            </div>
          </article>
        ))}
      </div>
      <Button
        type="button"
        className="ledger-glow mt-4"
        onClick={() =>
          setNotice("This preview does not move money or contact a bank.")
        }
      >
        Preview statement
      </Button>
      {notice ? (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          {notice}
        </p>
      ) : null}
    </section>
  )
}
