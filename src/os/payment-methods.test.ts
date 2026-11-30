import { describe, expect, it } from "vitest"
import { paymentMethodOptions } from "@/os/payment-methods.ts"

describe("payment method options", () => {
  it("lists cash and cards first, then other unique sources", () => {
    expect(
      paymentMethodOptions({
        cashAccounts: [{ name: "Fixture Bank" }],
        creditCards: [{ name: "Fixture Card" }, { name: "fixture card" }],
        transactions: [{ source: "Cash" }, { source: "Fixture Bank" }, { source: "  " }],
        current: "Octopus Fixture",
      })
    ).toEqual(["Fixture Bank", "Fixture Card", "Cash", "Octopus Fixture"])
  })

  it("keeps an unknown current value so an edit row still has a selection", () => {
    expect(
      paymentMethodOptions({
        cashAccounts: [],
        creditCards: [{ name: "Fixture Card" }],
        transactions: [],
        current: "Legacy Method",
      })
    ).toEqual(["Fixture Card", "Legacy Method"])
  })
})
