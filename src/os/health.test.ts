import { describe, expect, it } from "vitest"
import { CASH_ACCOUNTS, CREDIT_CARDS, BILLS, TODAY_ISO } from "@/os/dummy.ts"
import { evaluateFinancialHealth } from "@/os/logic.ts"

describe("2-state financial health", () => {
  it("is Critical · Due Soon on the dummy November 2026 dataset", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: CASH_ACCOUNTS,
      creditCards: CREDIT_CARDS,
      healthSimOverride: null,
      bills: BILLS,
      todayISO: TODAY_ISO,
    })
    expect(result.isCritical).toBe(true)
    expect(result.isAtRisk).toBe(true)
    expect(result.statusLabel).toBe("Critical · Due Soon")
    expect(result.nextCard?.name).toBe("HSBC Red")
    expect(result.nextAction.title).toContain("CLP Power")
  })

  it("can simulate Normal without changing dummy due dates", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: CASH_ACCOUNTS,
      creditCards: CREDIT_CARDS,
      healthSimOverride: "healthy",
      bills: BILLS,
      todayISO: TODAY_ISO,
    })
    expect(result.isCritical).toBe(false)
    expect(result.statusLabel).toBe("Normal · Cash Ready")
  })

  it("can simulate Critical · Risk Preview when due is not urgent", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: CASH_ACCOUNTS,
      creditCards: CREDIT_CARDS.map((card) => ({ ...card, dueDate: "2026-12-20" })),
      healthSimOverride: "risk",
      bills: BILLS,
      todayISO: TODAY_ISO,
    })
    expect(result.isCritical).toBe(true)
    expect(result.statusLabel).toBe("Critical · Risk Preview")
  })
})
