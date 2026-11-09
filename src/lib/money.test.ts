import { describe, expect, it } from "vitest"
import { SEED_TRANSACTIONS } from "@/data/sample.ts"
import {
  applyQuickAdd,
  filterTransactions,
  formatHkd,
  parseAmount,
} from "@/lib/money.ts"

describe("formatHkd", () => {
  it("formats unsigned and signed sample amounts", () => {
    expect(formatHkd(1450200)).toBe("HK$ 1,450,200")
    expect(formatHkd(48000, { signed: true })).toBe("+ HK$ 48,000")
    expect(formatHkd(-1280, { signed: true })).toBe("− HK$ 1,280")
    expect(formatHkd(10.5, { digits: 2 })).toBe("HK$ 10.50")
  })
})

describe("parseAmount", () => {
  it("accepts positive amounts with up to two decimals", () => {
    expect(parseAmount("10.5")).toBe(10.5)
    expect(parseAmount("1,280")).toBe(1280)
    expect(parseAmount("0")).toBeNull()
    expect(parseAmount("-5")).toBeNull()
    expect(parseAmount("1.234")).toBeNull()
    expect(parseAmount("")).toBeNull()
  })
})

describe("applyQuickAdd", () => {
  it("prepends a sample card payment and rejects an empty amount", () => {
    const rejected = applyQuickAdd(
      SEED_TRANSACTIONS,
      { mode: "pay", amount: "0", category: "Utilities" },
      "sample-1"
    )
    expect(rejected.ok).toBe(false)

    const added = applyQuickAdd(
      SEED_TRANSACTIONS,
      { mode: "transfer", amount: "250", category: "Utilities" },
      "sample-1"
    )
    expect(added.ok).toBe(true)
    if (!added.ok) {
      return
    }
    expect(added.transactions[0]).toMatchObject({
      id: "sample-1",
      description: "Transfer",
      category: "Transfer",
      amount: -250,
    })
    expect(added.transactions).toHaveLength(SEED_TRANSACTIONS.length + 1)
  })
})

describe("filterTransactions", () => {
  it("matches description or category", () => {
    expect(filterTransactions(SEED_TRANSACTIONS, "grocery")).toHaveLength(1)
    expect(filterTransactions(SEED_TRANSACTIONS, "income")).toHaveLength(2)
    expect(filterTransactions(SEED_TRANSACTIONS, "   ")).toHaveLength(
      SEED_TRANSACTIONS.length
    )
  })
})
