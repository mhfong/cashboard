import { addDaysIso, formatTimeHm, parseTimestampMs } from "@/os/format.ts"
import { canonicalCategory } from "@/os/logic.ts"
import type { Transaction } from "@/os/types.ts"

export const TX_PAGE_SIZE = 100
export const TX_WINDOW_DAYS = 30

export type TransportDayGroup = {
  kind: "transport-group"
  id: string
  date: string
  rows: Transaction[]
  total: number
  sources: string[]
  pendingCount: number
}

export type DayDisplayEntry =
  | { kind: "tx"; tx: Transaction }
  | TransportDayGroup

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

export function transactionWindowStartIso(todayISO: string, windowDays: number): string {
  const days = Math.max(1, Math.floor(windowDays))
  return addDaysIso(todayISO, -(days - 1))
}

export function sliceTransactionWindow(
  rows: Transaction[],
  todayISO: string,
  windowDays: number
): { rows: Transaction[]; windowStart: string; hasOlder: boolean } {
  const windowStart = transactionWindowStartIso(todayISO, windowDays)
  const ordered = orderTransactionsForList(rows)
  const visible = ordered.filter((tx) => tx.date >= windowStart)
  const hasOlder = ordered.length > visible.length
  return { rows: visible, windowStart, hasOlder }
}

function isFoldableTransportExpense(tx: Transaction): boolean {
  return tx.amount < 0 && canonicalCategory(tx.category) === "Transport"
}

/**
 * Collapses 2+ Transport expense entries on the same date into a single summary
 * group positioned at the newest Transport entry. Transport income (e.g. Octopus
 * Monthly Subsidy) and single-ride days stay ungrouped.
 */
export function groupDayRowsWithTransportFold(date: string, rows: readonly Transaction[]): DayDisplayEntry[] {
  const transportRows = rows.filter(isFoldableTransportExpense)
  if (transportRows.length < 2) {
    return rows.map((tx) => ({ kind: "tx", tx }))
  }

  const total =
    Math.round((transportRows.reduce((sum, tx) => sum + tx.amount, 0) + Number.EPSILON) * 100) / 100
  const sources: string[] = []
  let pendingCount = 0
  for (const tx of transportRows) {
    const src = tx.source.trim()
    if (src && !sources.includes(src)) sources.push(src)
    if (tx.status.trim().toLowerCase() === "pending") pendingCount += 1
  }

  const group: TransportDayGroup = {
    kind: "transport-group",
    id: `transport-group:${date}`,
    date,
    rows: transportRows,
    total,
    sources,
    pendingCount,
  }

  const entries: DayDisplayEntry[] = []
  let insertedGroup = false
  for (const tx of rows) {
    if (isFoldableTransportExpense(tx)) {
      if (!insertedGroup) {
        entries.push(group)
        insertedGroup = true
      }
      continue
    }
    entries.push({ kind: "tx", tx })
  }
  return entries
}
