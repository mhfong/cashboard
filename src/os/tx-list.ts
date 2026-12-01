import type { Transaction } from "@/os/types.ts"

export const TX_PAGE_SIZE = 100

export function orderTransactionsForList(rows: Transaction[]): Transaction[] {
  return [...rows].sort((a, b) => b.date.localeCompare(a.date))
}

export function sliceTransactionPage(rows: Transaction[], visibleCount: number): Transaction[] {
  return orderTransactionsForList(rows).slice(0, Math.max(0, visibleCount))
}
