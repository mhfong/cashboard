import { describe, expect, it } from "vitest"
import { applyTransactionBalanceDelta } from "@/os/balance-delta.ts"
import type { CreditCard, LedgerAccount, Transaction } from "@/os/types.ts"

const cashId = "00000000-0000-4000-8000-0000000000a1"
const cardAccountId = "00000000-0000-4000-8000-0000000000a2"
const cardId = "00000000-0000-4000-8000-0000000000c1"
const txId = "00000000-0000-4000-8000-0000000000b1"

function cashAccount(balance: number | null = 100): LedgerAccount {
  return {
    id: cashId,
    kind: "cash",
    slug: "cash",
    institution: "Cash",
    productName: "Cash",
    displayName: "Cash",
    currency: "HKD",
    isActive: true,
    bookBalance: balance,
  }
}

function cardAccount(balance: number | null = 0): LedgerAccount {
  return {
    id: cardAccountId,
    kind: "credit",
    slug: "hsbc-red",
    institution: "HSBC",
    productName: "HSBC Red",
    displayName: "HSBC Red",
    currency: "HKD",
    isActive: true,
    bookBalance: balance,
  }
}

function card(overrides: Partial<CreditCard> = {}): CreditCard {
  return {
    id: cardId,
    accountId: cardAccountId,
    name: "HSBC Red",
    creditLimit: 1000,
    statementBalance: 40,
    postStatementSpent: 10,
    unpaidBalance: 50,
    statementDate: "1999-07-01",
    dueDate: "1999-07-20",
    maxBorrowCredit: 0,
    paidThisCycle: false,
    borrowScheduled: false,
    borrowedThisCycle: false,
    ...overrides,
  }
}

function tx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: txId,
    date: "1999-07-05",
    description: "fixture",
    category: "Food",
    status: "Paid",
    amount: -20,
    source: "Cash",
    ...overrides,
  }
}

describe("transaction balance delta", () => {
  it("applies a cash expense as a book balance delta and reverses it on delete", () => {
    const accounts = [cashAccount()]
    const added = applyTransactionBalanceDelta([], [tx()], accounts, [])
    expect(added.accounts.find((account) => account.id === cashId)?.bookBalance).toBe(80)
    expect(added.cards).toEqual([])
    const removed = applyTransactionBalanceDelta([tx()], [], added.accounts, [])
    expect(removed.accounts.find((account) => account.id === cashId)?.bookBalance).toBe(100)
    expect(accounts[0]?.bookBalance).toBe(100)
  })

  it("changes a cash balance by the signed amount difference", () => {
    const accounts = [cashAccount()]
    const next = applyTransactionBalanceDelta([tx({ amount: -20 })], [tx({ amount: -35 })], accounts, [])
    expect(next.accounts.find((account) => account.id === cashId)?.bookBalance).toBe(85)
  })

  it("leaves balances alone when only the description changes", () => {
    const accounts = [cashAccount()]
    const cards = [card()]
    const next = applyTransactionBalanceDelta(
      [tx()],
      [tx({ description: "renamed" })],
      accounts,
      cards
    )
    expect(next.accounts).toBe(accounts)
    expect(next.cards).toBe(cards)
  })

  it("adds post-statement card spend after the cut and statement spend on or before it", () => {
    const accounts = [cardAccount(20)]
    const cards = [card()]
    const afterCut = applyTransactionBalanceDelta(
      [],
      [tx({ source: "HSBC Red", amount: -8, date: "1999-07-02" })],
      accounts,
      cards
    )
    expect(afterCut.accounts.find((account) => account.id === cardAccountId)?.bookBalance).toBe(12)
    expect(afterCut.cards[0]).toMatchObject({
      postStatementSpent: 18,
      statementBalance: 40,
      unpaidBalance: 58,
    })

    const onCut = applyTransactionBalanceDelta(
      [],
      [tx({ source: "HSBC Red", amount: -8, date: "1999-07-01" })],
      accounts,
      cards
    )
    expect(onCut.cards[0]).toMatchObject({
      statementBalance: 48,
      postStatementSpent: 10,
      unpaidBalance: 58,
    })
  })

  it("moves the same charge between statement and post-statement when the date crosses the cut", () => {
    const accounts = [cardAccount(0)]
    const cards = [card()]
    const before = tx({ source: "HSBC Red", amount: -20, date: "1999-07-03" })
    const after = tx({ source: "HSBC Red", amount: -20, date: "1999-06-30" })
    const next = applyTransactionBalanceDelta([before], [after], accounts, cards)
    expect(next.accounts[0]?.bookBalance).toBe(0)
    expect(next.cards[0]).toMatchObject({
      postStatementSpent: -10,
      statementBalance: 60,
      unpaidBalance: 50,
    })
  })

  it("moves the full amount when the payment method changes account", () => {
    const accounts = [cashAccount(100), cardAccount(0)]
    const cards = [card()]
    const next = applyTransactionBalanceDelta(
      [tx({ source: "Cash", amount: -20 })],
      [tx({ source: "HSBC Red", amount: -20, accountId: null })],
      accounts,
      cards
    )
    expect(next.accounts.find((account) => account.id === cashId)?.bookBalance).toBe(120)
    expect(next.accounts.find((account) => account.id === cardAccountId)?.bookBalance).toBe(-20)
    expect(next.cards[0]?.postStatementSpent).toBe(30)
  })

  it("keeps an explicit account id when the source text does not match the account name", () => {
    const accounts = [cashAccount(50)]
    const next = applyTransactionBalanceDelta(
      [],
      [tx({ source: "PayMe", accountId: cashId, amount: 15 })],
      accounts,
      []
    )
    expect(next.accounts[0]?.bookBalance).toBe(65)
  })

  it("links FPS, PayMe, Octopus, and Cash transactions to the primary cash savings account", () => {
    const savings: LedgerAccount = {
      ...cashAccount(1000),
      displayName: "HSBC HKD Statement Savings",
    }
    const afterFps = applyTransactionBalanceDelta([], [tx({ source: "FPS", amount: 500 })], [savings], [])
    expect(afterFps.accounts[0]?.bookBalance).toBe(1500)
    const afterPayMe = applyTransactionBalanceDelta(
      [],
      [tx({ source: "PayMe", amount: -120.5 })],
      afterFps.accounts,
      []
    )
    expect(afterPayMe.accounts[0]?.bookBalance).toBe(1379.5)
    const afterOctopus = applyTransactionBalanceDelta(
      [],
      [tx({ source: "Octopus", amount: -10 })],
      afterPayMe.accounts,
      []
    )
    expect(afterOctopus.accounts[0]?.bookBalance).toBe(1369.5)
    const afterCash = applyTransactionBalanceDelta(
      [],
      [tx({ source: "Cash", amount: -20 })],
      afterOctopus.accounts,
      []
    )
    expect(afterCash.accounts[0]?.bookBalance).toBe(1349.5)
  })

  it("does nothing for a payment method with no account or card", () => {
    const accounts = [cashAccount()]
    const cards = [card()]
    const next = applyTransactionBalanceDelta([], [tx({ source: "Gift Card" })], accounts, cards)
    expect(next.accounts).toBe(accounts)
    expect(next.cards).toBe(cards)
  })
})
