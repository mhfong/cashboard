import { useState } from "react"
import { Landmark, Wallet } from "lucide-react"
import { Sparkline } from "@/components/charts/Sparkline.tsx"
import { ChangePill } from "@/components/ledger/ChangePill.tsx"
import { PageHeading } from "@/components/ledger/PageTitle.tsx"
import { Badge } from "@/components/ui/badge.tsx"
import { Button } from "@/components/ui/button.tsx"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table.tsx"
import { HOLDINGS, MARKET_ROWS } from "@/data/sample.ts"
import { cn } from "@/lib/utils.ts"

const FILTERS = ["All", "Funds", "Cash"] as const
type Filter = (typeof FILTERS)[number]

const ICONS = [Landmark, Wallet]

export function InvestmentPage() {
  const [filter, setFilter] = useState<Filter>("All")
  const rows = MARKET_ROWS.filter(
    (row) => filter === "All" || row.kind === filter
  )

  return (
    <section>
      <PageHeading
        title="Investment"
        detail="Sample quotes in the Quantix card style. Prices are not live."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {HOLDINGS.map((holding, index) => {
          const Icon = ICONS[index] ?? Landmark
          const up = holding.change >= 0
          return (
            <article key={holding.id} className="ledger-card relative p-5">
              <span
                className={cn(
                  "absolute top-5 bottom-5 left-0 w-[3px] rounded-r-full",
                  up ? "bg-orange" : "bg-negative"
                )}
              />
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "flex size-11 items-center justify-center rounded-full",
                      up
                        ? "bg-orange/15 text-orange"
                        : "bg-primary/20 text-primary"
                    )}
                  >
                    <Icon className="size-5" />
                  </span>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {holding.pair}
                    </p>
                    <p className="text-base font-medium text-white">
                      {holding.name}
                    </p>
                  </div>
                </div>
                <Badge variant="outline" className="border-white/10">
                  Sample
                </Badge>
              </div>
              <p className="mt-5 text-sm text-muted-foreground">Price</p>
              <p className="mt-1 text-4xl font-semibold tracking-tight text-white tabular-nums">
                {holding.valueLabel}
              </p>
              <ChangePill
                className="mt-3"
                value={holding.change}
                label={holding.changeLabel}
              />
              <Sparkline
                className="mt-2 h-28 w-full"
                values={holding.series}
                tone={up ? "up" : "down"}
                endLabel={holding.endLabel}
              />
            </article>
          )
        })}
      </div>
      <div className="mt-8 mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-medium text-white">Market overview</h2>
        <div className="flex gap-2">
          {FILTERS.map((item) => (
            <Button
              key={item}
              type="button"
              size="sm"
              variant={filter === item ? "secondary" : "ghost"}
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
            >
              {item}
            </Button>
          ))}
        </div>
      </div>
      <div className="ledger-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="border-white/8 hover:bg-transparent">
              <TableHead className="pl-5 text-muted-foreground">No</TableHead>
              <TableHead className="text-muted-foreground">Holding</TableHead>
              <TableHead className="text-muted-foreground">Price</TableHead>
              <TableHead className="text-right text-muted-foreground">
                7D
              </TableHead>
              <TableHead className="pr-5 text-right text-muted-foreground">
                30D
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} className="border-white/8">
                <TableCell className="pl-5 text-muted-foreground">
                  {row.rank}
                </TableCell>
                <TableCell className="text-white">
                  {row.name}{" "}
                  <span className="text-muted-foreground">{row.ticker}</span>
                </TableCell>
                <TableCell className="text-white tabular-nums">
                  {row.price}
                </TableCell>
                <TableCell
                  className={cn(
                    "text-right tabular-nums",
                    row.week >= 0 ? "text-positive" : "text-negative"
                  )}
                >
                  {row.weekLabel}
                </TableCell>
                <TableCell
                  className={cn(
                    "pr-5 text-right tabular-nums",
                    row.month >= 0 ? "text-positive" : "text-negative"
                  )}
                >
                  {row.monthLabel}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  )
}
