import { describe, expect, it } from "vitest"
import {
  canonicalPaymentMethod,
  DEFAULT_PAYMENT_METHODS,
  isCreditCardPaymentMethod,
  paymentMethodOptions,
} from "@/os/payment-methods.ts"

describe("payment method options", () => {
  it("defaults to FPS, Cash, Octopus, and PayMe and appends credit card names dynamically", () => {
    expect(DEFAULT_PAYMENT_METHODS).toEqual(["FPS", "Cash", "Octopus", "PayMe"])
    expect(paymentMethodOptions()).toEqual(["FPS", "Cash", "Octopus", "PayMe"])
    const cards = [{ name: "HSBC Red" }, { name: "Citi Cash Back" }]
    expect(paymentMethodOptions(undefined, cards)).toEqual([
      "FPS",
      "Cash",
      "Octopus",
      "PayMe",
      "HSBC Red",
      "Citi Cash Back",
    ])
    expect(paymentMethodOptions("Legacy Method", cards)).toEqual([
      "FPS",
      "Cash",
      "Octopus",
      "PayMe",
      "HSBC Red",
      "Citi Cash Back",
      "Legacy Method",
    ])
    expect(isCreditCardPaymentMethod("FPS", cards)).toBe(false)
    expect(isCreditCardPaymentMethod("PayMe", cards)).toBe(false)
    expect(isCreditCardPaymentMethod("HSBC Red", cards)).toBe(true)
    expect(isCreditCardPaymentMethod("Citi Cash Back", cards)).toBe(true)
  })

  it("folds aliases onto canonical payment method names", () => {
    expect(canonicalPaymentMethod("Other")).toBe("Cash")
    expect(canonicalPaymentMethod("Others")).toBe("Cash")
    expect(canonicalPaymentMethod("Payme")).toBe("PayMe")
    expect(canonicalPaymentMethod("Mox Credit")).toBe("MOX")
    expect(canonicalPaymentMethod("IBKR")).toBe("FPS")
    expect(canonicalPaymentMethod("IBKR HKD")).toBe("FPS")
    expect(canonicalPaymentMethod("HSBC Checking")).toBe("FPS")
    expect(canonicalPaymentMethod("DBS Eminent")).toBe("DBS Eminent")
  })
})
