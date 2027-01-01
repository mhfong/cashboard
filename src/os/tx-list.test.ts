import { describe, expect, it } from "vitest"
import { suggestTransactionsByDescription } from "@/os/logic.ts"
import {
  TX_PAGE_SIZE,
  TX_WINDOW_DAYS,
  groupDayRowsWithTransportFold,
  orderTransactionsForList,
  sliceTransactionPage,
  sliceTransactionWindow,
  transactionWindowStartIso,
} from "@/os/tx-list.ts"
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

  it("slices a rolling 30-day window across year boundaries and expands by 30 days", () => {
    expect(TX_WINDOW_DAYS).toBe(30)
    expect(transactionWindowStartIso("2027-01-01", 30)).toBe("2026-12-03")
    expect(transactionWindowStartIso("2027-01-01", 60)).toBe("2026-11-03")

    const rows = [
      fixtureTx(1, "2027-01-02"), // tomorrow / upcoming entry stays visible
      fixtureTx(2, "2026-12-31"),
      fixtureTx(3, "2026-12-03"), // exact lower bound for 30d window
      fixtureTx(4, "2026-12-02"), // outside 30d, inside 60d
      fixtureTx(5, "2026-10-15"), // outside 60d
    ]

    const w30 = sliceTransactionWindow(rows, "2027-01-01", 30)
    expect(w30.windowStart).toBe("2026-12-03")
    expect(w30.rows.map((tx) => tx.id)).toEqual(["fixture-1", "fixture-2", "fixture-3"])
    expect(w30.hasOlder).toBe(true)

    const w60 = sliceTransactionWindow(rows, "2027-01-01", 60)
    expect(w60.rows.map((tx) => tx.id)).toEqual(["fixture-1", "fixture-2", "fixture-3", "fixture-4"])
    expect(w60.hasOlder).toBe(true)

    const w90 = sliceTransactionWindow(rows, "2027-01-01", 90)
    expect(w90.rows).toHaveLength(5)
    expect(w90.hasOlder).toBe(false)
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

describe("groupDayRowsWithTransportFold", () => {
  it("folds 2+ same-day Transport expenses at the newest Transport slot while keeping income ungrouped", () => {
    const rows: Transaction[] = [
      { id: "t1", date: "2026-12-16", description: "Dinner", category: "Food", status: "Paid", amount: -152, source: "Cash" },
      { id: "t2", date: "2026-12-16", description: "MTR", category: "Transport", status: "Paid", amount: -4.9, source: "Octopus" },
      { id: "t3", date: "2026-12-16", description: "Candy", category: "Food", status: "Paid", amount: -66, source: "Cash" },
      { id: "t4", date: "2026-12-16", description: "Bus", category: "Transport", status: "Paid", amount: -3.7, source: "Octopus" },
      { id: "t5", date: "2026-12-16", description: "Uber", category: "Transport", status: "Pending", amount: -80, source: "HSBC Red" },
      { id: "t6", date: "2026-12-16", description: "Octopus Monthly Subsidy", category: "Transport", status: "Paid", amount: 116.9, source: "Octopus" },
    ]
    const entries = groupDayRowsWithTransportFold("2026-12-16", rows)
    expect(entries.map((e) => e.kind)).toEqual(["tx", "transport-group", "tx", "tx"])
    const group = entries[1]
    expect(group.kind).toBe("transport-group")
    if (group.kind === "transport-group") {
      expect(group.rows.map((r) => r.id)).toEqual(["t2", "t4", "t5"])
      expect(group.total).toBe(-88.6)
      expect(group.sources).toEqual(["Octopus", "HSBC Red"])
      expect(group.pendingCount).toBe(1)
    }
    expect(entries[3].kind === "tx" && entries[3].tx.id).toBe("t6")
  })

  it("does not fold when a day has only 1 Transport expense", () => {
    const rows: Transaction[] = [
      { id: "t1", date: "2026-12-16", description: "MTR", category: "Transport", status: "Paid", amount: -4.9, source: "Octopus" },
      { id: "t2", date: "2026-12-16", description: "Octopus Monthly Subsidy", category: "Transport", status: "Paid", amount: 116.9, source: "Octopus" },
    ]
    const entries = groupDayRowsWithTransportFold("2026-12-16", rows)
    expect(entries.map((e) => e.kind)).toEqual(["tx", "tx"])
  })
})

describe("suggestTransactionsByDescription", () => {
  it("returns the most common category and payment method across matches even if the latest entry used a different one", () => {
    const rows: Transaction[] = [
      { id: "1", date: "2026-12-01", description: "fuwah", category: "Food", status: "Paid", amount: -50, source: "Octopus" },
      { id: "2", date: "2026-12-05", description: "Fuwah", category: "Food", status: "Paid", amount: -48, source: "octopus" },
      { id: "3", date: "2026-12-10", description: "fuwah", category: "Others", status: "Pending", amount: -52, source: "HSBC Red" },
    ]
    const [suggestion] = suggestTransactionsByDescription(rows, "fuw")
    expect(suggestion).toMatchObject({
      description: "fuwah",
      count: 3,
      category: "Food",
      source: "Octopus",
    })
  })

  it("breaks frequency ties by the most recent date", () => {
    const rows: Transaction[] = [
      { id: "1", date: "2026-12-01", description: "Cafe", category: "Food", status: "Paid", amount: -40, source: "Cash" },
      { id: "2", date: "2026-12-12", description: "Cafe", category: "Entertainment", status: "Paid", amount: -45, source: "PayMe" },
    ]
    const [suggestion] = suggestTransactionsByDescription(rows, "cafe")
    expect(suggestion?.category).toBe("Entertainment")
    expect(suggestion?.source).toBe("PayMe")
  })
})
