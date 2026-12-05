import { formatTimeHm, parseTimestampMs } from "@/os/format.ts"
import type { Transaction } from "@/os/types.ts"

export const TX_PAGE_SIZE = 100

function timeOfDayMinutes(value?: string | null): number {
  const hm = formatTimeHm(value)
  if (!hm) return -1
  const [hh, mm] = hm.split(":").map(Number)
  return hh * 60 + mm
}

export function compareTransactionsNewestFirst(
  a: Pick<Transaction, "date" | "createdAt" | "id">,
  b: Pick<Transaction, "date" | "createdAt" | "id">
): number {
  const byDate = b.date.localeCompare(a.date)
  if (byDate !== 0) return byDate
  const byHm = timeOfDayMinutes(b.createdAt) - timeOfDayMinutes(a.createdAt)
  if (byHm !== 0) return byHm
  const byTs = (parseTimestampMs(b.createdAt) ?? 0) - (parseTimestampMs(a.createdAt) ?? 0)
  if (byTs !== 0) return byTs
  return b.id.localeCompare(a.id, undefined, { numeric: true })
}

export function orderTransactionsForList(rows: Transaction[]): Transaction[] {
  return [...rows].sort(compareTransactionsNewestFirst)
}

export function sliceTransactionPage(rows: Transaction[], visibleCount: number): Transaction[] {
  return orderTransactionsForList(rows).slice(0, Math.max(0, visibleCount))
}
