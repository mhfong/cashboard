import { describe, expect, it } from "vitest"
import {
  computePendingConfirmations,
  gmailKeyForId,
  pruneDismissedPendingKeys,
  remotePendingIdFromKey,
  shortcutKeyForId,
  shortcutRemoteIdFromKey,
} from "@/os/pending-confirmations.ts"
import type { Transaction } from "@/os/types.ts"

const HISTORY_TXS: Transaction[] = [
  { id: "tx-1", date: "2026-11-01", description: "netflix", category: "Bills", status: "Paid", amount: -118, source: "HSBC Red" },
  { id: "tx-2", date: "2026-11-02", description: "clubsim", category: "Bills", status: "Paid", amount: -88, source: "HSBC Red" },
  { id: "tx-3", date: "2026-11-02", description: "icloud", category: "Bills", status: "Paid", amount: -78, source: "HSBC Red" },
  { id: "tx-4", date: "2026-11-28", description: "youtube", category: "Bills", status: "Paid", amount: -208, source: "HSBC Red" },
  { id: "tx-5", date: "2026-11-11", description: "youtube member", category: "Bills", status: "Paid", amount: -25, source: "HSBC Red" },
  { id: "tx-6", date: "2026-11-19", description: "Google One", category: "Bills", status: "Paid", amount: -38, source: "HSBC Red" },
  { id: "tx-7", date: "2026-10-28", description: "Monthly Salary", category: "Salary", status: "Settled", amount: 32000, source: "FPS" },
  { id: "tx-8", date: "2026-10-28", description: "Pay to parent", category: "Home", status: "Paid", amount: -8000, source: "FPS" },
  { id: "tx-9", date: "2026-11-27", description: "Monthly Salary", category: "Salary", status: "Settled", amount: 32660, source: "FPS" },
  { id: "tx-10", date: "2026-11-27", description: "Pay to parent", category: "Home", status: "Paid", amount: -8000, source: "FPS" },
  { id: "tx-11", date: "2026-11-18", description: "IKEA Towels", category: "Home", status: "Paid", amount: -150, source: "MOX" },
]

describe("computePendingConfirmations", () => {
  it("shows only clubsim, icloud, netflix, and youtube for monthly Bills on the 1st and skips already-entered items", () => {
    const txs: Transaction[] = [
      { id: "tx-dec-1", date: "2026-12-01", description: "netflix", category: "Bills", status: "Pending", amount: -118, source: "HSBC Red" },
      ...HISTORY_TXS,
    ]
    const res = computePendingConfirmations({
      transactions: txs,
      todayISO: "2026-12-05",
      incomeDay: 28,
    })
    expect(res.monthIncomeDate).toBe("2026-12-28")
    // Netflix is already in Dec; youtube member & Google One are excluded; clubsim, icloud (+CBF), netflix CBF, youtube remain
    expect(res.items.map((i) => ({ kind: i.sourceKind, desc: i.description, date: i.date, amt: i.amount }))).toEqual([
      { kind: "monthly-bill", desc: "clubsim", date: "2026-12-01", amt: -88 },
      { kind: "monthly-bill", desc: "icloud", date: "2026-12-01", amt: -78 },
      { kind: "monthly-bill", desc: "icloud CBF", date: "2026-12-01", amt: -0.78 },
      { kind: "monthly-bill", desc: "netflix CBF", date: "2026-12-01", amt: -1.18 },
      { kind: "monthly-bill", desc: "youtube", date: "2026-12-01", amt: -208 },
    ])
  })

  it("shows all four bills (clubsim, icloud, netflix, youtube) on the 1st of the next month when none are entered yet", () => {
    const txs: Transaction[] = [
      { id: "tx-dec-sal", date: "2026-12-28", description: "Monthly Salary", category: "Salary", status: "Settled", amount: 32660, source: "FPS" },
      { id: "tx-dec-home", date: "2026-12-28", description: "Pay to parent", category: "Home", status: "Paid", amount: -8000, source: "FPS" },
      ...HISTORY_TXS,
    ]
    const res = computePendingConfirmations({
      transactions: txs,
      todayISO: "2027-01-01",
      incomeDay: 28,
    })
    expect(res.items.map((i) => ({ kind: i.sourceKind, desc: i.description, date: i.date, amt: i.amount }))).toEqual([
      { kind: "monthly-bill", desc: "clubsim", date: "2027-01-01", amt: -88 },
      { kind: "monthly-bill", desc: "icloud", date: "2027-01-01", amt: -78 },
      { kind: "monthly-bill", desc: "icloud CBF", date: "2027-01-01", amt: -0.78 },
      { kind: "monthly-bill", desc: "netflix", date: "2027-01-01", amt: -118 },
      { kind: "monthly-bill", desc: "netflix CBF", date: "2027-01-01", amt: -1.18 },
      { kind: "monthly-bill", desc: "youtube", date: "2027-01-01", amt: -208 },
    ])
  })

  it("generates Salary on Income Day and Home pay-to-parent the day after Income Day", () => {
    const onIncomeDay = computePendingConfirmations({
      transactions: HISTORY_TXS,
      todayISO: "2026-12-28",
      incomeDay: 28,
    })
    expect(onIncomeDay.items.map((i) => ({ kind: i.sourceKind, desc: i.description, date: i.date, amt: i.amount }))).toEqual([
      { kind: "income-day-salary", desc: "Monthly Salary", date: "2026-12-28", amt: 32660 },
      { kind: "monthly-bill", desc: "clubsim", date: "2026-12-01", amt: -88 },
      { kind: "monthly-bill", desc: "icloud", date: "2026-12-01", amt: -78 },
      { kind: "monthly-bill", desc: "icloud CBF", date: "2026-12-01", amt: -0.78 },
      { kind: "monthly-bill", desc: "netflix", date: "2026-12-01", amt: -118 },
      { kind: "monthly-bill", desc: "netflix CBF", date: "2026-12-01", amt: -1.18 },
      { kind: "monthly-bill", desc: "youtube", date: "2026-12-01", amt: -208 },
    ])

    const dayAfter = computePendingConfirmations({
      transactions: HISTORY_TXS,
      todayISO: "2026-12-29",
      incomeDay: 28,
    })
    expect(dayAfter.items.map((i) => ({ kind: i.sourceKind, desc: i.description, date: i.date, amt: i.amount }))).toEqual([
      { kind: "income-day-salary", desc: "Monthly Salary", date: "2026-12-28", amt: 32660 },
      { kind: "income-day-home", desc: "Pay to parent", date: "2026-12-29", amt: -8000 },
      { kind: "monthly-bill", desc: "clubsim", date: "2026-12-01", amt: -88 },
      { kind: "monthly-bill", desc: "icloud", date: "2026-12-01", amt: -78 },
      { kind: "monthly-bill", desc: "icloud CBF", date: "2026-12-01", amt: -0.78 },
      { kind: "monthly-bill", desc: "netflix", date: "2026-12-01", amt: -118 },
      { kind: "monthly-bill", desc: "netflix CBF", date: "2026-12-01", amt: -1.18 },
      { kind: "monthly-bill", desc: "youtube", date: "2026-12-01", amt: -208 },
    ])
  })

  it("omits dismissed keys and already-confirmed current-month Salary and Home entries", () => {
    const txs: Transaction[] = [
      { id: "tx-dec-sal", date: "2026-12-28", description: "Monthly Salary", category: "Salary", status: "Settled", amount: 33000, source: "FPS" },
      { id: "tx-dec-home", date: "2026-12-28", description: "Pay to parent", category: "Home", status: "Paid", amount: -8000, source: "FPS" },
      ...HISTORY_TXS,
    ]
    const res = computePendingConfirmations({
      transactions: txs,
      todayISO: "2026-12-29",
      incomeDay: 28,
      dismissedKeys: [
        "monthly-bill:2026-12:netflix",
        "monthly-bill:2026-12:youtube",
        "monthly-bill-cbf:2026-12:icloud",
        "monthly-bill-cbf:2026-12:netflix",
      ],
    })
    expect(res.items.map((i) => i.description)).toEqual(["clubsim", "icloud"])
  })

  it("skips HSBC 1% CBF rows when icloud or netflix is paid with a non-HSBC card or CBF is already recorded", () => {
    const txs: Transaction[] = [
      { id: "tx-1", date: "2026-11-01", description: "icloud", category: "Bills", status: "Paid", amount: -78, source: "SC Mastercard" },
      { id: "tx-2", date: "2026-11-02", description: "netflix", category: "Bills", status: "Paid", amount: -118, source: "HSBC Red" },
      { id: "tx-3", date: "2026-12-01", description: "netflix CBF", category: "Bills", status: "Pending", amount: -1.18, source: "HSBC Red" },
    ]
    const res = computePendingConfirmations({
      transactions: txs,
      todayISO: "2026-12-05",
      incomeDay: 28,
    })
    expect(res.items.map((i) => i.description)).toEqual(["icloud", "netflix"])
  })

  it("prepends external iPhone Shortcut items ahead of scheduled drafts in newest-first order", () => {
    const k1 = shortcutKeyForId("abc-1")
    const k2 = gmailKeyForId("abc-2")
    expect(shortcutRemoteIdFromKey(k1)).toBe("abc-1")
    expect(remotePendingIdFromKey(k1)).toBe("abc-1")
    expect(remotePendingIdFromKey(k2)).toBe("abc-2")
    expect(shortcutRemoteIdFromKey("monthly-bill:2026-12:netflix")).toBeNull()
    expect(remotePendingIdFromKey("monthly-bill:2026-12:netflix")).toBeNull()

    const res = computePendingConfirmations({
      transactions: HISTORY_TXS,
      todayISO: "2026-12-05",
      incomeDay: 28,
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
          "monthly-bill:2025-11:netflix",
          "monthly-bill:2025-12:clubsim",
          "monthly-bill:2026-12:icloud",
          "monthly-bill:2026-12:icloud",
          "  ",
        ],
        "2026-12-06"
      )
    ).toEqual([
      "monthly-bill:2025-12:clubsim",
      "monthly-bill:2026-12:icloud",
    ])
  })
})
