import { describe, expect, it } from "vitest"
import {
  computePendingConfirmations,
  gmailKeyForId,
  pruneDismissedPendingKeys,
  remotePendingIdFromKey,
  shortcutKeyForId,
  shortcutRemoteIdFromKey,
} from "@/os/pending-confirmations.ts"
import type { RegularExpense, Transaction } from "@/os/types.ts"

const HISTORY_TXS: Transaction[] = [
  { id: "tx-1", date: "2026-11-01", description: "netflix", category: "Bills", status: "Paid", amount: -118, source: "HSBC Red" },
  { id: "tx-2", date: "2026-11-02", description: "clubsim", category: "Bills", status: "Paid", amount: -88, source: "HSBC Red" },
  { id: "tx-7", date: "2026-10-28", description: "Monthly Salary", category: "Salary", status: "Settled", amount: 32000, source: "FPS" },
  { id: "tx-9", date: "2026-11-27", description: "Monthly Salary", category: "Salary", status: "Settled", amount: 32660, source: "FPS" },
]

const SAMPLE_REGULARS: RegularExpense[] = [
  { id: "reg-1", description: "clubsim", category: "Bills", dayOfMonth: 5, amount: 88, source: "HSBC Red" },
  { id: "reg-2", description: "Pay to parent", category: "Home", dayOfMonth: 15, amount: 8000, source: "FPS" },
]

describe("computePendingConfirmations", () => {
  it("does not auto-schedule hardcoded 1st-of-month Bills or Income+1 Home when no regularExpenses are configured", () => {
    const res = computePendingConfirmations({
      transactions: HISTORY_TXS,
      todayISO: "2026-12-05",
      incomeDay: 28,
    })
    expect(res.items).toEqual([])
  })

  it("schedules configured Regular Expenses (Home & Bills) once their dayOfMonth arrives and skips future days", () => {
    const on5th = computePendingConfirmations({
      transactions: HISTORY_TXS,
      todayISO: "2026-12-05",
      incomeDay: 28,
      regularExpenses: SAMPLE_REGULARS,
    })
    expect(on5th.items.map((i) => ({ kind: i.sourceKind, badge: i.ruleBadge, desc: i.description, date: i.date, amt: i.amount }))).toEqual([
      { kind: "regular-expense", badge: "Bills · 5th", desc: "clubsim", date: "2026-12-05", amt: -88 },
    ])

    const on15th = computePendingConfirmations({
      transactions: HISTORY_TXS,
      todayISO: "2026-12-15",
      incomeDay: 28,
      regularExpenses: SAMPLE_REGULARS,
    })
    expect(on15th.items.map((i) => ({ kind: i.sourceKind, badge: i.ruleBadge, desc: i.description, date: i.date, amt: i.amount }))).toEqual([
      { kind: "regular-expense", badge: "Bills · 5th", desc: "clubsim", date: "2026-12-05", amt: -88 },
      { kind: "regular-expense", badge: "Home · 15th", desc: "Pay to parent", date: "2026-12-15", amt: -8000 },
    ])
  })

  it("generates Salary on Income Day alongside due Regular Expenses", () => {
    const onIncomeDay = computePendingConfirmations({
      transactions: HISTORY_TXS,
      todayISO: "2026-12-28",
      incomeDay: 28,
      regularExpenses: SAMPLE_REGULARS,
    })
    expect(onIncomeDay.items.map((i) => ({ kind: i.sourceKind, desc: i.description, date: i.date, amt: i.amount }))).toEqual([
      { kind: "income-day-salary", desc: "Monthly Salary", date: "2026-12-28", amt: 32660 },
      { kind: "regular-expense", desc: "clubsim", date: "2026-12-05", amt: -88 },
      { kind: "regular-expense", desc: "Pay to parent", date: "2026-12-15", amt: -8000 },
    ])
  })

  it("omits dismissed keys and already-confirmed current-month Salary and Regular Expense entries", () => {
    const txs: Transaction[] = [
      { id: "tx-dec-sal", date: "2026-12-28", description: "Monthly Salary", category: "Salary", status: "Settled", amount: 33000, source: "FPS" },
      { id: "tx-dec-home", date: "2026-12-15", description: "Pay to parent", category: "Home", status: "Paid", amount: -8000, source: "FPS" },
      ...HISTORY_TXS,
    ]
    const res = computePendingConfirmations({
      transactions: txs,
      todayISO: "2026-12-29",
      incomeDay: 28,
      regularExpenses: SAMPLE_REGULARS,
      dismissedKeys: ["regular-expense:2026-12:reg-1"],
    })
    expect(res.items).toEqual([])
  })

  it("prepends external iPhone Shortcut items ahead of scheduled drafts", () => {
    const k1 = shortcutKeyForId("abc-1")
    const k2 = gmailKeyForId("abc-2")
    expect(shortcutRemoteIdFromKey(k1)).toBe("abc-1")
    expect(remotePendingIdFromKey(k1)).toBe("abc-1")
    expect(remotePendingIdFromKey(k2)).toBe("abc-2")
    expect(shortcutRemoteIdFromKey("regular-expense:2026-12:reg-1")).toBeNull()
    expect(remotePendingIdFromKey("regular-expense:2026-12:reg-1")).toBeNull()

    const res = computePendingConfirmations({
      transactions: HISTORY_TXS,
      todayISO: "2026-12-05",
      incomeDay: 28,
      regularExpenses: SAMPLE_REGULARS,
      externalItems: [
        {
          key: k1,
          remoteId: "abc-1",
          sourceKind: "shortcut",
          ruleBadge: "iPhone Shortcut",
          checkStatus: "matched",
          date: "2026-12-05",
          description: "7-Eleven",
          category: "Food",
          amount: -24,
          source: "Octopus",
        },
        {
          key: k2,
          remoteId: "abc-2",
          sourceKind: "gmail",
          ruleBadge: "Gmail",
          date: "2026-12-05",
          description: "Sample Bakery",
          category: "Food",
          amount: -45,
          source: "PayMe",
        },
      ],
    })
    expect(res.items.slice(0, 2).map((i) => ({ kind: i.sourceKind, desc: i.description, check: i.checkStatus }))).toEqual([
      { kind: "shortcut", desc: "7-Eleven", check: "matched" },
      { kind: "gmail", desc: "Sample Bakery", check: undefined },
    ])
  })

  it("prunes dismissed pending keys older than 12 months and deduplicates entries", () => {
    expect(
      pruneDismissedPendingKeys(
        [
          "regular-expense:2025-11:reg-1",
          "regular-expense:2025-12:reg-1",
          "regular-expense:2026-12:reg-1",
          "regular-expense:2026-12:reg-1",
          "  ",
        ],
        "2026-12-06"
      )
    ).toEqual([
      "regular-expense:2025-12:reg-1",
      "regular-expense:2026-12:reg-1",
    ])
  })
})
