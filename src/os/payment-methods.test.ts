import { describe, expect, it } from "vitest"
import {
  canonicalPaymentMethod,
  PAYMENT_METHODS,
  paymentMethodOptions,
} from "@/os/payment-methods.ts"

describe("payment method options", () => {
  it("uses the closed payment-method list", () => {
    expect(paymentMethodOptions()).toEqual([...PAYMENT_METHODS])
    expect(paymentMethodOptions("Legacy Method")).toEqual([...PAYMENT_METHODS, "Legacy Method"])
  })

  it("folds aliases onto the closed list", () => {
    expect(canonicalPaymentMethod("Other")).toBe("Others")
    expect(canonicalPaymentMethod("Payme")).toBe("PayMe")
    expect(canonicalPaymentMethod("Mox Credit")).toBe("MOX")
    expect(canonicalPaymentMethod("SC")).toBe("SC Mastercard")
    expect(canonicalPaymentMethod("IBKR HKD")).toBe("IBKR")
    expect(canonicalPaymentMethod("HSBC Checking")).toBe("Others")
    expect(canonicalPaymentMethod("DBS Eminent")).toBe("DBS Eminent")
  })
})
