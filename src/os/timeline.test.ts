import { describe, expect, it } from "vitest"
import type { CreditCard } from "@/os/types.ts"
import { reconcilePaidCardCycles, swapCreditCardPositions } from "@/os/logic.ts"
import { CREDIT_CARDS, TODAY_ISO } from "@/os/dummy.ts"
import { addDaysIso, addMonthsIso } from "@/os/format.ts"
import {
  TL_COL_EMPTY,
  TL_COL_EVENT,
  creditTimelineWindow,
  incomeDatesInWindow,
  monthlyIncomeDateForMonth,
  nextIncomeIso,
  regularExpenseDateForMonth,
  regularExpenseDatesInWindow,
  resolveCardCycleDates,
  timelineColumnLayout,
  timelineCycleForCard,
  upcomingCycleDate,
} from "@/os/logic.ts"

describe("timeline cycle dates", () => {
  it("keeps the same day of month when advancing", () => {
    expect(addMonthsIso("2026-11-12", 1)).toBe("2026-12-12")
    expect(addMonthsIso("2026-12-08", 1)).toBe("2027-01-08")
    expect(addMonthsIso("2026-01-31", 1)).toBe("2026-02-28")
  })

  it("keeps dummy November dates inside the dummy today window", () => {
    expect(upcomingCycleDate("2026-11-20", TODAY_ISO)).toBe("2026-11-20")
    expect(upcomingCycleDate("2026-11-26", TODAY_ISO)).toBe("2026-11-26")
    expect(nextIncomeIso(TODAY_ISO)).toBe("2026-11-28")
    const hsbc = timelineCycleForCard(CREDIT_CARDS[0]!, TODAY_ISO)
    expect(hsbc.statementDate).toBe("2026-11-20")
    expect(hsbc.dueDate).toBe("2026-11-26")
    expect(hsbc.borrowDate).toBe("2026-11-21")
    const window = creditTimelineWindow(TODAY_ISO)
    expect(window.start).toBe(addDaysIso(TODAY_ISO, -60))
    expect(window.days).toBe(121)
  })

  it("keeps statement and due days that still fall in the ±60 day range", () => {
    const today = "2026-11-30"
    expect(upcomingCycleDate("2026-11-12", today)).toBe("2026-11-12")
    expect(upcomingCycleDate("2026-12-08", today)).toBe("2026-12-08")
    expect(upcomingCycleDate("2026-11-01", today)).toBe("2026-11-01")
    expect(upcomingCycleDate("2026-11-26", today)).toBe("2026-11-26")
    expect(nextIncomeIso(today)).toBe("2026-12-28")
    const window = creditTimelineWindow(today)
    expect(window.start).toBe("2026-10-01")
    expect(window.days).toBe(121)
  })

  it("uses a full column for event days and a narrow column otherwise", () => {
    const today = "2026-11-23"
    const layout = timelineColumnLayout(today, ["2026-11-26", "2026-11-28"])
    const dueIdx = 63
    const emptyIdx = 2
    expect(layout.days).toBe(121)
    expect(layout.widths[dueIdx]).toBe(TL_COL_EVENT)
    expect(addDaysIso(layout.start, dueIdx)).toBe("2026-11-26")
    expect(layout.widths[emptyIdx]).toBe(TL_COL_EMPTY)
    expect(layout.widths[60]).toBe(TL_COL_EVENT)
    expect(layout.total).toBeGreaterThan(60 * TL_COL_EMPTY)
    expect(layout.total).toBeLessThan(121 * TL_COL_EVENT)

    const stacked = timelineColumnLayout(today, ["2026-11-26"], new Map([["2026-11-26", 2]]))
    expect(stacked.widths[dueIdx]).toBe(2 * TL_COL_EVENT)

    const compact = timelineColumnLayout(today, ["2026-11-26"], undefined, {
      eventWidth: 68,
      emptyWidth: 20,
    })
    expect(compact.widths[dueIdx]).toBe(68)
    expect(compact.widths[emptyIdx]).toBe(20)
  })

  it("resolves fixed monthly days and advances +1 month when paidThisCycle is true", () => {
    expect(resolveCardCycleDates(12, 8, false, "2026-12-04")).toEqual({
      statementDate: "2026-11-12",
      dueDate: "2026-12-08",
    })
    expect(resolveCardCycleDates(12, 8, true, "2026-12-04")).toEqual({
      statementDate: "2026-12-12",
      dueDate: "2027-01-08",
    })
    expect(resolveCardCycleDates(31, 15, false, "2026-03-10")).toEqual({
      statementDate: "2026-02-28",
      dueDate: "2026-03-15",
    })
  })

  it("shifts 28th monthly income dates backward to Friday when the 28th falls on a weekend", () => {
    expect(monthlyIncomeDateForMonth(2026, 9)).toBe("2026-10-28") // Wed
    expect(monthlyIncomeDateForMonth(2026, 10)).toBe("2026-11-27") // Sat -> Fri
    expect(monthlyIncomeDateForMonth(2026, 11)).toBe("2026-12-28") // Mon
    expect(monthlyIncomeDateForMonth(2027, 1)).toBe("2027-02-26") // Sun -> Fri
    const win = creditTimelineWindow("2026-12-04")
    expect(incomeDatesInWindow(win.start, win.days)).toEqual([
      "2026-10-28",
      "2026-11-27",
      "2026-12-28",
      "2027-01-28",
    ])
    expect(monthlyIncomeDateForMonth(2026, 10, 15)).toBe("2026-11-13") // Sun -> Fri
  })

  it("computes user-configured Regular Expense (Home & Bills) dates within the timeline window", () => {
    const win = creditTimelineWindow("2026-12-04")
    expect(regularExpenseDateForMonth(2027, 1, 31)).toBe("2027-02-28")
    const map = regularExpenseDatesInWindow(win.start, win.days, [
      { id: "r1", description: "Pay to parent", category: "Home", dayOfMonth: 29, amount: 8000, source: "FPS" },
      { id: "r2", description: "Netflix", category: "Bills", dayOfMonth: 10, amount: 118, source: "HSBC Red" },
    ])
    expect([...map.keys()].sort()).toEqual([
      "2026-10-10",
      "2026-10-29",
      "2026-11-10",
      "2026-11-29",
      "2026-12-10",
      "2026-12-29",
      "2027-01-10",
      "2027-01-29",
    ])
    expect(map.get("2026-12-10")?.[0]?.description).toBe("Netflix")
    expect(map.get("2026-12-29")?.[0]?.category).toBe("Home")
  })
})

describe("reconcilePaidCardCycles", () => {
  const base = {
    id: "c1", name: "HSBC Red", statementDay: 12, dueDay: 7, statementDate: "2026-12-12",
    dueDate: "2027-01-07", paidThisCycle: true, lastPaidDate: "2026-11-20",
  } as unknown as CreditCard
  it("resets flag after next cut passed", () => {
    const r = reconcilePaidCardCycles([base], "2026-12-12")
    expect(r.changed).toBe(true)
    expect(r.cards[0].paidThisCycle).toBe(false)
    expect(r.cards[0].dueDate).toBe("2027-01-07")
  })
  it("keeps flag before the cut", () => {
    const r = reconcilePaidCardCycles([base], "2026-12-05")
    expect(r.changed).toBe(false)
    expect(r.cards[0]).toBe(base)
  })
  it("resolves lastPaidDate from actionHistory when missing on Supabase-loaded card", () => {
    const noLastPaid = { ...base, lastPaidDate: undefined }
    const history = [
      {
        id: "ah-1",
        label: "Statement Paid",
        status: "applied" as const,
        createdAt: "2026-11-20T10:00:00Z",
        action: {
          type: "card-pay" as const,
          prevCard: noLastPaid,
          nextCard: { ...noLastPaid, lastPaidDate: "2026-11-20" },
          due: 1000,
          settledTxIds: [],
        },
      },
    ]
    const afterCut = reconcilePaidCardCycles([noLastPaid], "2026-12-12", { actionHistory: history })
    expect(afterCut.changed).toBe(true)
    expect(afterCut.cards[0].paidThisCycle).toBe(false)
    expect(afterCut.cards[0].dueDate).toBe("2027-01-07")

    const beforeCut = reconcilePaidCardCycles([noLastPaid], "2026-12-05", { actionHistory: history })
    expect(beforeCut.changed).toBe(false)
  })
  it("re-buckets statementBalance and postStatementSpent when pending txs match total but drifted across statementDate", () => {
    const mox = {
      id: "c-mox",
      name: "MOX",
      statementDay: 1,
      dueDay: 26,
      statementDate: "2026-12-01",
      dueDate: "2026-12-26",
      statementBalance: 39905.06,
      postStatementSpent: 0,
      unpaidBalance: 39905.06,
      paidThisCycle: false,
    } as unknown as CreditCard
    const txs = [
      { id: "t1", date: "2026-12-01", status: "Pending", amount: -389, source: "MOX" },
      { id: "t2", date: "2026-12-11", status: "Pending", amount: -39516.06, source: "MOX" },
    ] as unknown as import("@/os/types.ts").Transaction[]
    const r = reconcilePaidCardCycles([mox], "2026-12-13", { transactions: txs })
    expect(r.changed).toBe(true)
    expect(r.cards[0].statementBalance).toBe(389)
    expect(r.cards[0].postStatementSpent).toBe(39516.06)
  })
  it("does not overwrite manual statementBalance when total differs from pending txs", () => {
    const manual = {
      id: "c-manual",
      name: "SC Mastercard",
      statementDay: 12,
      dueDay: 8,
      statementDate: "2026-12-12",
      dueDate: "2027-01-08",
      statementBalance: 5000,
      postStatementSpent: 100,
      unpaidBalance: 5100,
      paidThisCycle: false,
    } as unknown as CreditCard
    const txs = [
      { id: "t1", date: "2026-12-13", status: "Pending", amount: -100, source: "SC Mastercard" },
    ] as unknown as import("@/os/types.ts").Transaction[]
    const r = reconcilePaidCardCycles([manual], "2026-12-13", { transactions: txs })
    expect(r.changed).toBe(false)
    expect(r.cards[0]).toBe(manual)
  })
  it("resets stale paidThisCycle using pending transactions when lastPaidDate and actionHistory are missing", () => {
    const staleCard = {
      id: "c-mox",
      name: "MOX",
      statementDay: 1,
      dueDay: 26,
      statementDate: "2027-02-01",
      dueDate: "2027-02-26",
      statementBalance: 2500,
      postStatementSpent: 0,
      unpaidBalance: 2500,
      paidThisCycle: true,
    } as unknown as CreditCard
    const txs = [
      { id: "t1", date: "2026-12-31", status: "Pending", amount: -2500, source: "MOX" },
    ] as unknown as import("@/os/types.ts").Transaction[]
    const r = reconcilePaidCardCycles([staleCard], "2027-01-02", { transactions: txs })
    expect(r.changed).toBe(true)
    expect(r.cards[0].paidThisCycle).toBe(false)
    expect(r.cards[0].statementDate).toBe("2027-01-01")
    expect(r.cards[0].dueDate).toBe("2027-01-26")
  })
  it("snaps double-shifted paid card cycle dates back to the canonical cycle so today never falls in Past Statement", () => {
    const driftedMox = {
      id: "c-mox",
      name: "MOX",
      statementDay: 1,
      dueDay: 26,
      statementDate: "2027-03-01",
      dueDate: "2027-03-26",
      statementBalance: 0,
      postStatementSpent: 0,
      unpaidBalance: 0,
      paidThisCycle: true,
      lastPaidDate: "2027-01-02",
    } as unknown as CreditCard
    const r = reconcilePaidCardCycles([driftedMox], "2027-01-02")
    expect(r.changed).toBe(true)
    expect(r.cards[0].paidThisCycle).toBe(true)
    expect(r.cards[0].statementDate).toBe("2027-02-01")
    expect(r.cards[0].dueDate).toBe("2027-02-26")
    expect(addMonthsIso(r.cards[0].statementDate, -1)).toBe("2027-01-01")
  })
})

describe("swapCreditCardPositions", () => {
  it("interchanges two cards directly and normalizes sequential sortOrder", () => {
    const swapped = swapCreditCardPositions(CREDIT_CARDS, "cc-hsbc-red", "cc-dbs-eminent")
    expect(swapped.map((c) => c.id)).toEqual(["cc-dbs-eminent", "cc-sc-mc", "cc-mox", "cc-hsbc-red"])
    expect(swapped.map((c) => c.sortOrder)).toEqual([0, 1, 2, 3])
  })

  it("returns the original array reference when ids match or are missing", () => {
    expect(swapCreditCardPositions(CREDIT_CARDS, "cc-mox", "cc-mox")).toBe(CREDIT_CARDS)
    expect(swapCreditCardPositions(CREDIT_CARDS, "missing", "cc-mox")).toBe(CREDIT_CARDS)
  })
})
