import { describe, expect, it } from "vitest"
import { formatCardLast4, formatHkdInt } from "@/os/format.ts"
import {
  applyPreviewBalancesOverlay,
  markPostStatementCardExpenses,
} from "@/os/preview-balances.ts"
import type { CashAccount, CreditCard, Transaction } from "@/os/types.ts"

const cash: CashAccount[] = [
  { id: "fixture-chk", name: "Fixture Checking", balance: 10 },
  { id: "fixture-sav", name: "Fixture Savings", balance: 20 },
]

const cards: CreditCard[] = [
  {
    id: "fixture-cc",
    name: "Fixture Card",
    last4: "0001",
    creditLimit: 1000,
    statementBalance: 100,
    postStatementSpent: 10,
    unpaidBalance: 110,
    statementDate: "1999-06-01",
    dueDate: "1999-06-20",
    maxBorrowCredit: 50,
    paidThisCycle: false,
    borrowScheduled: true,
    borrowedThisCycle: true,
  },
]

function tx(partial: Partial<Transaction> & Pick<Transaction, "id" | "date" | "amount" | "source" | "status">): Transaction {
  return {
    description: "fixture row",
    category: "Food",
    ...partial,
  }
}

describe("preview balances overlay", () => {
  it("overlays matching cash and cards and skips overlay:false rows", () => {
    const result = applyPreviewBalancesOverlay(cash, cards, {
      previewTodayISO: "1999-06-15",
      cashAccounts: [
        { id: "fixture-chk", overlay: true, name: "Fixture Live Checking", balance: 12.34 },
        { id: "fixture-sav", overlay: false, name: "Should Stay Dummy", balance: 99 },
      ],
      creditCards: [
        {
          id: "fixture-cc",
          overlay: true,
          name: "Fixture Live Card",
          last4: "9999",
          creditLimit: 2000,
          statementBalance: 80.5,
          postStatementSpent: 5.25,
          unpaidBalance: 85.75,
          statementDate: "1999-06-02",
          dueDate: "1999-06-22",
          paidThisCycle: true,
        },
      ],
    })
    expect(result.previewTodayISO).toBe("1999-06-15")
    expect(result.cashAccounts[0]).toMatchObject({
      name: "Fixture Live Checking",
      balance: 12.34,
    })
    expect(result.cashAccounts[1]).toEqual(cash[1])
    expect(result.creditCards[0]).toMatchObject({
      name: "Fixture Live Card",
      last4: "9999",
      creditLimit: 2000,
      statementBalance: 80.5,
      postStatementSpent: 5.25,
      unpaidBalance: 85.75,
      statementDate: "1999-06-02",
      dueDate: "1999-06-22",
      paidThisCycle: true,
      maxBorrowCredit: 50,
      borrowScheduled: true,
      borrowedThisCycle: true,
    })
  })

  it("clears an unknown last-4 instead of keeping the dummy digits", () => {
    const result = applyPreviewBalancesOverlay(cash, cards, {
      creditCards: [{ id: "fixture-cc", overlay: true, last4: null }],
    })
    expect(result.creditCards[0]?.last4).toBe("")
    expect(formatCardLast4(result.creditCards[0]?.last4)).toBe("")
  })

  it("keeps dummy figures when the payload is missing", () => {
    const result = applyPreviewBalancesOverlay(cash, cards, null)
    expect(result.cashAccounts).toEqual(cash)
    expect(result.creditCards).toEqual(cards)
    expect(result.previewTodayISO).toBeNull()
  })
})

describe("post-statement expense status", () => {
  it("marks later card expenses Pending and leaves statement-backed rows Paid", () => {
    const rows = markPostStatementCardExpenses(
      [
        tx({ id: "fixture-a", date: "1999-06-03", amount: -4, source: "HSBC Red", status: "Paid" }),
        tx({ id: "fixture-b", date: "1999-06-01", amount: -4, source: "HSBC Red", status: "Paid" }),
        tx({ id: "fixture-c", date: "1999-06-03", amount: -4, source: "Cash", status: "Paid" }),
        tx({ id: "fixture-d", date: "1999-06-03", amount: 4, source: "HSBC Red", status: "Settled" }),
        tx({ id: "fixture-e", date: "1999-07-02", amount: -4, source: "MOX", status: "Paid" }),
        tx({ id: "fixture-f", date: "1999-06-03", amount: -4, source: "SC Mastercard", status: "Paid" }),
      ],
      [
        { ...cards[0]!, id: "fixture-red", name: "HSBC Red", statementDate: "1999-06-01" },
        { ...cards[0]!, id: "fixture-mox", name: "MOX", statementDate: "1999-07-01" },
        { ...cards[0]!, id: "fixture-sc", name: "SC", statementDate: "1999-06-01" },
      ]
    )
    expect(rows.find((row) => row.id === "fixture-a")?.status).toBe("Pending")
    expect(rows.find((row) => row.id === "fixture-b")?.status).toBe("Paid")
    expect(rows.find((row) => row.id === "fixture-c")?.status).toBe("Paid")
    expect(rows.find((row) => row.id === "fixture-d")?.status).toBe("Settled")
    expect(rows.find((row) => row.id === "fixture-e")?.status).toBe("Pending")
    expect(rows.find((row) => row.id === "fixture-f")?.status).toBe("Pending")
  })
})

describe("money formatting", () => {
  it("keeps cents on live overlay figures and whole dollars on dummy integers", () => {
    expect(formatHkdInt(12.34)).toBe("HK$ 12.34")
    expect(formatHkdInt(12)).toBe("HK$ 12")
    expect(formatCardLast4("1234")).toBe("•••• 1234")
  })
})
