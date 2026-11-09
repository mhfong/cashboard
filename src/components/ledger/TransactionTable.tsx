import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table.tsx"
import { formatHkd, type Transaction } from "@/lib/money.ts"
import { cn } from "@/lib/utils.ts"

export function TransactionTable({ rows }: { rows: readonly Transaction[] }) {
  return (
    <div className="ledger-card overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="border-white/8 hover:bg-transparent">
            <TableHead className="pl-5 text-muted-foreground">
              Description
            </TableHead>
            <TableHead className="text-muted-foreground">Category</TableHead>
            <TableHead className="text-muted-foreground">Date</TableHead>
            <TableHead className="pr-5 text-right text-muted-foreground">
              Amount
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow className="border-white/8 hover:bg-transparent">
              <TableCell
                colSpan={4}
                className="py-8 text-center text-muted-foreground"
              >
                No sample transactions match that search.
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow key={row.id} className="border-white/8">
                <TableCell className="py-3.5 pl-5 text-white">
                  {row.description}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {row.category}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {row.date}
                </TableCell>
                <TableCell
                  className={cn(
                    "py-3.5 pr-5 text-right font-medium tabular-nums",
                    row.amount >= 0 ? "text-positive" : "text-negative"
                  )}
                >
                  {formatHkd(row.amount, { signed: true })}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}
