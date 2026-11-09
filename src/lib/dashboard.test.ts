import { describe, expect, it } from "vitest"
import {
  BILLS,
  CARD_TIMELINE,
  EXPENSE_CATEGORY_SHARES,
  MONTHLY_FLOW,
  PRIOR_CARD_LOAN,
  SAMPLE_AS_OF,
  TOTAL_BALANCE,
  TOTAL_CASH,
  UNPAID_CARD_BILLS,
} from "@/data/sample.ts"
import {
  buildDashboardSummary,
  cashFlowStatus,
  categoryAmounts,
  formatSignedPercent,
  periodAverages,
  splitTimeline,
} from "@/lib/dashboard.ts"

const summary = buildDashboardSummary({
  asOf: SAMPLE_AS_OF,
  balance: TOTAL_BALANCE,
  cash: TOTAL_CASH,
  unpaidCards: UNPAID_CARD_BILLS,
  priorLoan: PRIOR_CARD_LOAN,
  months: MONTHLY_FLOW,
  categoryShares: EXPENSE_CATEGORY_SHARES,
  bills: BILLS,
  cardEvents: CARD_TIMELINE,
})

describe("cashFlowStatus", () => {
  it("is at risk only when expense is greater than income", () => {
    expect(cashFlowStatus(42000, 46800)).toBe("At Risk")
    expect(cashFlowStatus(50000, 30000)).toBe("Healthy")
    expect(cashFlowStatus(100, 100)).toBe("Healthy")
  })
})

describe("dashboard summary", () => {
  it("builds the six sample metrics from cash, cards, and monthly flow", () => {
    expect(summary.balance.amount).toBe(1_450_200)
    expect(formatSignedPercent(summary.balance.change)).toBe("+2.4%")
    expect(summary.cash.amount).toBe(186_400)
    expect(summary.loan.amount).toBe(9580)
    expect(formatSignedPercent(summary.loan.change)).toBe("−1.4%")
    expect(summary.cashFlow).toBe("At Risk")
    expect(summary.cashFlowMonth).toBe("Nov")
    expect(summary.averageExpense.amount).toBe(
      Math.round(periodAverages(MONTHLY_FLOW).expense)
    )
    expect(summary.averageSaving.amount).toBe(
      Math.round(periodAverages(MONTHLY_FLOW).saving)
    )
  })

  it("splits category amounts so they add up to average expense", () => {
    const total = summary.categories.reduce((sum, item) => sum + item.amount, 0)
    expect(total).toBe(summary.averageExpense.amount)
    expect(categoryAmounts(100, [{ category: "Rent", share: 1 }])).toEqual([
      { category: "Rent", amount: 100 },
    ])
  })

  it("keeps the past month and upcoming bill dates", () => {
    expect(summary.past.map((event) => event.date)).toEqual([
      "2026-10-12",
      "2026-10-15",
      "2026-10-20",
      "2026-10-25",
      "2026-10-28",
      "2026-11-02",
    ])
    expect(summary.upcoming.map((event) => event.detail)).toEqual([
      "Sample card ···· 3301",
      "Electricity",
      "Sample card ···· 1881",
      "Mobile",
      "Sample card ···· 4242",
      "Rent",
      "Insurance",
      "Sample card ···· 1881",
      "Sample card ···· 3301",
      "Sample card ···· 4242",
    ])
    for (const card of ["4242", "1881", "3301"]) {
      expect(
        summary.past.some(
          (event) => event.kind === "statement" && event.detail.includes(card)
        )
      ).toBe(true)
      expect(
        summary.upcoming.some(
          (event) => event.kind === "due" && event.detail.includes(card)
        )
      ).toBe(true)
    }
    expect(
      splitTimeline(
        [
          {
            id: "old",
            date: "2026-09-01",
            title: "Old",
            detail: "x",
            kind: "due",
          },
        ],
        SAMPLE_AS_OF
      )
    ).toEqual({
      past: [],
      upcoming: [],
    })
  })
})
