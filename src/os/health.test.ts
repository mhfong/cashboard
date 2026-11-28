import { describe, expect, it } from "vitest"
import { CASH_ACCOUNTS, CREDIT_CARDS, DEFAULT_GUARDRAILS, DEFAULT_THRESHOLDS, MONTHLY_SERIES, BILLS } from "@/os/dummy.ts"
import { evaluateFinancialHealth } from "@/os/logic.ts"

describe("2-state financial health", () => {
  it("is Healthy on the dummy November 2026 dataset", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: CASH_ACCOUNTS,
      creditCards: CREDIT_CARDS,
      monthlySeries: MONTHLY_SERIES,
      guardrails: DEFAULT_GUARDRAILS,
      thresholds: DEFAULT_THRESHOLDS,
      healthSimOverride: null,
      bills: BILLS,
    })
    expect(result.isAtRisk).toBe(false)
    expect(result.nextAction.title).toContain("CLP Power")
  })

  it("can simulate At Risk without a Critical state", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: CASH_ACCOUNTS,
      creditCards: CREDIT_CARDS,
      monthlySeries: MONTHLY_SERIES,
      guardrails: DEFAULT_GUARDRAILS,
      thresholds: DEFAULT_THRESHOLDS,
      healthSimOverride: "risk",
      bills: BILLS,
    })
    expect(result.isAtRisk).toBe(true)
    expect(result.reasons.length).toBeGreaterThan(0)
  })
})
