import { useState } from "react"
import { PageHeading } from "@/components/ledger/PageTitle.tsx"
import { Badge } from "@/components/ui/badge.tsx"
import { Button } from "@/components/ui/button.tsx"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx"
import { BILLS } from "@/data/sample.ts"

export function BillingPage() {
  const [notice, setNotice] = useState<string | null>(null)

  return (
    <section>
      <PageHeading
        title="Billing"
        detail="Placeholder bills for the visual shell. This preview does not pay anyone."
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-3">
          {BILLS.map((bill) => (
            <article
              key={bill.id}
              className="ledger-card flex items-center justify-between gap-4 px-5 py-4"
            >
              <div>
                <h2 className="text-base font-medium text-white">
                  {bill.name}
                </h2>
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
        <Card className="ledger-card h-fit ring-0">
          <CardHeader>
            <CardTitle className="text-white">Next Card Payment</CardTitle>
            <CardDescription>
              Sample card ···· 4242 · due 28 Nov
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-3xl font-semibold tracking-tight text-white tabular-nums">
              HK$ 6,480
            </p>
            <Button
              type="button"
              className="ledger-glow w-full"
              onClick={() =>
                setNotice("This preview does not move money or contact a bank.")
              }
            >
              Preview statement
            </Button>
            {notice ? (
              <p role="status" className="text-sm text-muted-foreground">
                {notice}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </section>
  )
}
