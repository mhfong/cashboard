import type { Transaction } from "@/os/types.ts"

export const TX_PAGE_SIZE = 100

function timestampMillis(value?: string | null): number {
  const raw = String(value ?? "").trim()
  if (!raw || /^\d{4}-\d{2}-\d{2}$/.test(raw)) return 0
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw)
    ? raw.replace(" ", "T")
    : raw
  const ms = Date.parse(normalized)
  return Number.isFinite(ms) ? ms : 0
}

export function compareTransactionsNewestFirst(
  a: Pick<Transaction, "date" | "createdAt" | "id">,
  b: Pick<Transaction, "date" | "createdAt" | "id">
): number {
  const byDate = b.date.localeCompare(a.date)
  if (byDate !== 0) return byDate
  const byTs = timestampMillis(b.createdAt) - timestampMillis(a.createdAt)
  if (byTs !== 0) return byTs
  return b.id.localeCompare(a.id)
}

export function orderTransactionsForList(rows: Transaction[]): Transaction[] {
  return [...rows].sort(compareTransactionsNewestFirst)
}

export function sliceTransactionPage(rows: Transaction[], visibleCount: number): Transaction[] {
  return orderTransactionsForList(rows).slice(0, Math.max(0, visibleCount))
}
