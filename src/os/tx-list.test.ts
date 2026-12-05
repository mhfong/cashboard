import { describe, expect, it } from "vitest"
import { TX_PAGE_SIZE, orderTransactionsForList, sliceTransactionPage } from "@/os/tx-list.ts"
import type { Transaction } from "@/os/types.ts"

function fixtureTx(index: number, date: string): Transaction {
  return {
    id: `fixture-${index}`,
    date,
    description: `fixture row ${index}`,
    category: "Food",
    status: "Paid",
    amount: -1,
    source: "Cash",
  }
}

describe("transaction list paging", () => {
  it("keeps the first page at 100 rows when more exist", () => {
    const rows = Array.from({ length: 120 }, (_, index) =>
      fixtureTx(index, `1999-06-${String((index % 28) + 1).padStart(2, "0")}`)
    )
    expect(TX_PAGE_SIZE).toBe(100)
    const firstPage = sliceTransactionPage(rows, TX_PAGE_SIZE)
    expect(firstPage).toHaveLength(100)
    expect(sliceTransactionPage(rows, TX_PAGE_SIZE * 2)).toHaveLength(120)
  })

  it("shows newest dates first so scroll-down loads older rows", () => {
    const rows = [
      fixtureTx(1, "1999-01-02"),
      fixtureTx(2, "1999-03-01"),
      fixtureTx(3, "1999-01-01"),
    ]
    expect(orderTransactionsForList(rows).map((tx) => tx.id)).toEqual([
      "fixture-2",
      "fixture-1",
      "fixture-3",
    ])
  })

  it("sorts same-day transactions by newest createdAt timestamp first", () => {
    const rows: Transaction[] = [
      { ...fixtureTx(1, "2026-12-05"), createdAt: "2026-12-05T09:15:00.000Z" },
      { ...fixtureTx(2, "2026-12-05"), createdAt: "2026-12-05T14:45:00.000Z" },
      { ...fixtureTx(3, "2026-12-05") },
      { ...fixtureTx(4, "2026-12-05"), createdAt: "2026-12-05T11:30:00.000Z" },
    ]
    expect(orderTransactionsForList(rows).map((tx) => tx.id)).toEqual([
      "fixture-2",
      "fixture-4",
      "fixture-1",
      "fixture-3",
    ])
  })

  it("handles Postgres +00 timestamps and numeric id tie-breaking", () => {
    const rows: Transaction[] = [
      { ...fixtureTx(9, "2026-12-05"), createdAt: "2026-12-05" },
      { ...fixtureTx(10, "2026-12-05") },
      { ...fixtureTx(1, "2026-12-05"), createdAt: "2026-12-05 09:15:00+00" },
      { ...fixtureTx(2, "2026-12-05"), createdAt: "2026-12-05 14:45:00.123456+00" },
    ]
    expect(orderTransactionsForList(rows).map((tx) => tx.id)).toEqual([
      "fixture-2",
      "fixture-1",
      "fixture-10",
      "fixture-9",
    ])
  })

  it("sorts same-day transactions by displayed HKT hh:mm descending even if createdAt crossed midnight", () => {
    const rows: Transaction[] = [
      { ...fixtureTx(1, "2026-12-05"), createdAt: "2026-12-05T18:03:00.000Z" }, // 02:03 HKT (Dec 6)
      { ...fixtureTx(2, "2026-12-05"), createdAt: "2026-12-05T14:13:00.000Z" }, // 22:13 HKT
      { ...fixtureTx(3, "2026-12-05"), createdAt: "2026-12-05T08:42:00.000Z" }, // 16:42 HKT
      { ...fixtureTx(4, "2026-12-05"), createdAt: "2026-12-04T17:22:00.000Z" }, // 01:22 HKT
    ]
    expect(orderTransactionsForList(rows).map((tx) => tx.id)).toEqual([
      "fixture-2", // 22:13
      "fixture-3", // 16:42
      "fixture-1", // 02:03
      "fixture-4", // 01:22
    ])
  })
})
