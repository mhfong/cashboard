import { describe, expect, it } from "vitest"
import { creditCashAccounts } from "@/os/logic.ts"

describe("creditCashAccounts", () => {
  it("adds the draw to the first cash account", () => {
    const next = creditCashAccounts(
      [
        { id: "chk", name: "Checking", balance: 100 },
        { id: "sav", name: "Savings", balance: 50 },
      ],
      25
    )
    expect(next[0]).toMatchObject({ id: "chk", balance: 125 })
    expect(next[1]).toMatchObject({ id: "sav", balance: 50 })
  })

  it("creates a cash account when none exist so borrow can raise cash and loan together", () => {
    expect(creditCashAccounts([], 5000)).toEqual([{ id: "cash-checking", name: "Cash", balance: 5000 }])
  })
})
