import { describe, expect, it } from "vitest"
import { evaluateAmountFormula, isAmountFormula } from "./amount-formula"

describe("evaluateAmountFormula", () => {
  it("parses plain numbers and commas", () => {
    expect(evaluateAmountFormula("88")).toBe(88)
    expect(evaluateAmountFormula("88.50")).toBe(88.5)
    expect(evaluateAmountFormula("1,200.5")).toBe(1200.5)
  })

  it("evaluates +, -, *, / with standard precedence and parentheses", () => {
    expect(evaluateAmountFormula("88+92+110")).toBe(290)
    expect(evaluateAmountFormula("100 - 25.5")).toBe(74.5)
    expect(evaluateAmountFormula("12 * 3.5")).toBe(42)
    expect(evaluateAmountFormula("100 / 4")).toBe(25)
    expect(evaluateAmountFormula("10 + 20 * 3")).toBe(70)
    expect(evaluateAmountFormula("(10 + 20) * 3")).toBe(90)
    expect(evaluateAmountFormula("0.1 + 0.2")).toBe(0.3)
  })

  it("returns null for invalid expressions or division by zero", () => {
    expect(evaluateAmountFormula("")).toBeNull()
    expect(evaluateAmountFormula("88+")).toBeNull()
    expect(evaluateAmountFormula("10/0")).toBeNull()
    expect(evaluateAmountFormula("abc")).toBeNull()
    expect(evaluateAmountFormula("()")).toBeNull()
  })

  it("detects when input is a formula", () => {
    expect(isAmountFormula("88.50")).toBe(false)
    expect(isAmountFormula("88+92+110")).toBe(true)
    expect(isAmountFormula("100-20")).toBe(true)
    expect(isAmountFormula("(10+20)*3")).toBe(true)
  })
})
