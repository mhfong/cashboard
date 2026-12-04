import { describe, expect, it } from "vitest"
import { CASH_ACCOUNTS, CREDIT_CARDS, BILLS, TODAY_ISO } from "@/os/dummy.ts"
import { borrowDescriptionForCard, computeKpiDeltas, computeKpis, evaluateFinancialHealth } from "@/os/logic.ts"

describe("2-state financial health", () => {
  it("is Critical · Due Soon on the dummy November 2026 dataset", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: CASH_ACCOUNTS,
      creditCards: CREDIT_CARDS,
      bills: BILLS,
      todayISO: TODAY_ISO,
    })
    expect(result.isCritical).toBe(true)
    expect(result.isAtRisk).toBe(true)
    expect(result.statusLabel).toBe("Critical · Due Soon")
    expect(result.nextCard?.name).toBe("HSBC Red")
    expect(result.nextAction.title).toContain("HSBC Red")
  })

  it("is Normal · Cash Ready when due is more than 3 days away and cash covers due", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: CASH_ACCOUNTS,
      creditCards: CREDIT_CARDS.map((card) => ({ ...card, dueDate: "2026-12-20" })),
      bills: BILLS,
      todayISO: TODAY_ISO,
    })
    expect(result.isCritical).toBe(false)
    expect(result.statusLabel).toBe("Normal · Cash Ready")
  })

  it("is Critical · Cash Shortfall when cash does not cover the next due", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: [{ balance: 1000 }],
      creditCards: CREDIT_CARDS.map((card) => ({ ...card, dueDate: "2026-12-20" })),
      bills: BILLS,
      todayISO: TODAY_ISO,
    })
    expect(result.isCritical).toBe(true)
    expect(result.statusLabel).toBe("Critical · Cash Shortfall")
  })
})

describe("computeKpis", () => {
  it("computes monthlyExpense and monthlySaving as all-time monthly averages", () => {
    const kpis = computeKpis(
      [{ balance: 10000 }],
      [],
      [],
      [
        { label: "Oct26", income: 50000, expense: 20000 },
        { label: "Nov26", income: 40000, expense: 10000 },
        { label: "Dec26", income: 0, expense: 900 },
      ],
      0,
      0
    )
    expect(kpis.cashFlow).toBe(10000)
    expect(kpis.totalCash).toBe(10000)
    expect(kpis.monthlyExpense).toBe(10300)
    expect(kpis.monthlySaving).toBe(19700)
  })

  it("maps the 4 cards to their unified borrow descriptions", () => {
    expect(borrowDescriptionForCard("DBS Eminent")).toBe("DBS Max Borrow Cash")
    expect(borrowDescriptionForCard("HSBC Red")).toBe("Payme Max Borrow Cash")
    expect(borrowDescriptionForCard("MOX")).toBe("MOX Max Borrow Cash")
    expect(borrowDescriptionForCard("SC")).toBe("SC Pay Max Borrow Cash")
    expect(borrowDescriptionForCard("SC Mastercard")).toBe("SC Pay Max Borrow Cash")
  })

  it("computes totalLoan from unpaid (Pending) Loan expenses and aligns cashFlow with totalCash", () => {
    const kpis = computeKpis(
      [{ balance: 41551.93 }],
      [],
      [],
      [
        { label: "Oct26", income: 40000, expense: 10000 },
        { label: "Nov26", income: 50000, expense: 20000 },
      ],
      0,
      0,
      [
        { category: "Loan", status: "Pending", amount: -10000 },
        { category: "Loan", status: "Pending", amount: -5000 },
        { category: "Loan", status: "Pending", amount: -60000 },
        { category: "Loan", status: "Pending", amount: -10000 },
        { category: "Loan", status: "Paid", amount: -25000 },
        { category: "Loan", status: "Cleared", amount: 10000 },
        { category: "Travel", status: "Pending", amount: -5880 },
      ]
    )
    expect(kpis.totalLoan).toBe(85000)
    expect(kpis.cashFlow).toBe(41551.93)
    expect(kpis.totalCash).toBe(41551.93)
  })

  it("computes percentage change vs last month for all 6 KPIs from transactions", () => {
    const txs = [
      { date: "2026-10-15", category: "Salary", status: "Settled", amount: 50000 },
      { date: "2026-10-20", category: "Food", status: "Paid", amount: -10000 },
      { date: "2026-10-22", category: "Loan", status: "Pending", amount: -5000 },
      { date: "2026-11-15", category: "Salary", status: "Settled", amount: 60000 },
      { date: "2026-11-20", category: "Food", status: "Paid", amount: -20000 },
      { date: "2026-11-22", category: "IBKR Deposit", status: "Settled", amount: -10000 },
    ]
    const kpis = computeKpis(
      [{ balance: 100000 }],
      [{ balance: 50000 }],
      [],
      [{ label: "Nov26", income: 60000, expense: 20000 }],
      0,
      0,
      txs
    )
    const deltas = computeKpiDeltas(kpis, txs, "2026-11-23")
    expect(deltas["cash-flow"]).toEqual({ pct: 42.9, up: true })
    expect(deltas["monthly-loan"]).toEqual({ pct: 0, up: true })
    expect(deltas["investment-balance"]).toEqual({ pct: 25, up: true })
    expect(deltas["monthly-expense"]).toEqual({ pct: 50, up: true })
    expect(deltas["monthly-saving"]).toEqual({ pct: 0, up: true })
    expect(deltas["net-balance"].pct).toBeCloseTo(36.4, 1)
  })
})
