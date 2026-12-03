import { describe, expect, it } from "vitest"
import {
  accountFromRow,
  borrowLoanFrom,
  cardFromRow,
  cashAccountsFrom,
  diffById,
  investmentAccountsFrom,
  prepareCreditAccounts,
  rowFromAccount,
  rowFromCard,
  rowFromTransaction,
  sameCreditCard,
  sameTransaction,
  transactionFromRow,
  withBorrowLoan,
  withCashBalances,
  type AccountRow,
} from "@/os/supabase-map.ts"
import { hongKongTodayIso, isSupabaseConfigured, routerBasename } from "@/os/supabase.ts"
import type { CreditCard, LedgerAccount, Transaction } from "@/os/types.ts"

const ownerId = "00000000-0000-4000-8000-000000000001"
const accountId = "00000000-0000-4000-8000-0000000000aa"

const fixtureTx: Transaction = {
  id: "00000000-0000-4000-8000-0000000000b1",
  date: "1999-07-01",
  description: "fixture meal",
  category: "Food",
  status: "Paid",
  amount: -12.5,
  source: "Cash",
  excludeFromChart: false,
}

const fixtureCard = (): CreditCard => ({
  id: "00000000-0000-4000-8000-0000000000c1",
  accountId,
  name: "Fixture Card",
  last4: "0001",
  creditLimit: 1000,
  statementBalance: 10,
  postStatementSpent: 5,
  unpaidBalance: 15,
  statementDate: "1999-07-02",
  dueDate: "1999-07-20",
  maxBorrowCredit: 0,
  paidThisCycle: false,
  borrowScheduled: false,
  borrowedThisCycle: false,
})

describe("supabase mapping", () => {
  it("round-trips a fixture expense onto the live transaction columns", () => {
    const row = rowFromTransaction(fixtureTx, ownerId)
    expect(row).toMatchObject({
      id: fixtureTx.id,
      owner_id: ownerId,
      amount: 12.5,
      category: "Food",
      trans_date: "1999-07-01",
      source: "Cash",
      type: "expense",
      status: "Paid",
      exclude_from_chart: false,
      cleaned_description: "fixture meal",
      original_description: "fixture meal",
      currency: "HKD",
    })
    expect(row).not.toHaveProperty("user_id")
    expect(row).not.toHaveProperty("userId")
    expect(row).not.toHaveProperty("payment_method")
    expect(row).not.toHaveProperty("date")
    const back = transactionFromRow(row)
    expect(back).toMatchObject({
      id: fixtureTx.id,
      date: "1999-07-01",
      category: "Food",
      amount: -12.5,
      source: "Cash",
      status: "Paid",
      excludeFromChart: false,
    })
  })

  it("keeps status and chart exclusion on the ledger row", () => {
    const row = rowFromTransaction(
      { ...fixtureTx, status: "Pending", excludeFromChart: true, amount: 40 },
      ownerId
    )
    expect(row.status).toBe("Pending")
    expect(row.type).toBe("income")
    expect(row.exclude_from_chart).toBe(true)
    expect(transactionFromRow(row)).toMatchObject({
      status: "Pending",
      amount: 40,
      excludeFromChart: true,
    })
  })

  it("keeps Other payment methods as the ledger value Others", () => {
    const row = rowFromTransaction({ ...fixtureTx, source: "Other" }, ownerId)
    expect(row.source).toBe("Others")
  })

  it("links a transaction to the account with the same display name", () => {
    const cash: LedgerAccount = {
      id: accountId,
      kind: "cash",
      slug: "cash",
      institution: "Bank",
      productName: "Cash",
      displayName: "Cash",
      last4: null,
      currency: "HKD",
      isActive: true,
      notes: null,
      bookBalance: 10,
      borrowLoanBalance: null,
    }
    const row = rowFromTransaction(fixtureTx, ownerId, [cash])
    expect(row.account_id).toBe(accountId)
    expect(row.account_kind).toBe("cash")
  })

  it("round-trips a credit card onto owner_id and a credit account id", () => {
    const card = fixtureCard()
    const row = rowFromCard(card, ownerId)
    expect(row.owner_id).toBe(ownerId)
    expect(row.account_id).toBe(accountId)
    expect(row).not.toHaveProperty("account_kind")
    expect(row.display_name).toBe("Fixture Card")
    expect(row.credit_limit).toBe(1000)
    expect(row.borrow_scheduled).toBe(0)
    expect(row.borrowed_this_cycle).toBe(0)
    expect(row).not.toHaveProperty("user_id")
    expect(cardFromRow(row)).toMatchObject(card)
  })

  it("reads a generated account_kind and leaves it off the next write", () => {
    const card = fixtureCard()
    card.creditLimit = 1500.5
    card.statementBalance = 10.25
    card.postStatementSpent = 0.5
    card.maxBorrowCredit = 250.75
    const written = rowFromCard(card, ownerId)
    expect(written).not.toHaveProperty("account_kind")
    expect(written.credit_limit).toBe(1500.5)
    expect(written.statement_balance).toBe(10.25)
    expect(written.post_statement_spent).toBe(0.5)
    expect(written.max_borrow_credit).toBe(250.75)
    const stored = { ...written, account_kind: "credit" }
    const read = cardFromRow(stored)
    expect(read).toMatchObject({
      name: "Fixture Card",
      creditLimit: 1500.5,
      statementBalance: 10.25,
      postStatementSpent: 0.5,
      maxBorrowCredit: 250.75,
    })
    expect(rowFromCard(read!, ownerId)).not.toHaveProperty("account_kind")
  })

  it("keeps a borrowed amount on the numeric cycle columns", () => {
    const card = fixtureCard()
    card.borrowedThisCycle = true
    card.borrowedAmount = 250
    card.maxBorrowCredit = 400
    const row = rowFromCard(card, ownerId)
    expect(row.borrowed_this_cycle).toBe(250)
    expect(cardFromRow(row)?.borrowedThisCycle).toBe(true)
    expect(cardFromRow(row)?.borrowedAmount).toBe(250)
  })

  it("creates a credit account when a card does not already have one", () => {
    const card = fixtureCard()
    delete card.accountId
    const cash: LedgerAccount = {
      id: "00000000-0000-4000-8000-0000000000d1",
      kind: "cash",
      slug: "cash",
      institution: "Bank",
      productName: "Cash",
      displayName: "Cash",
      last4: null,
      currency: "HKD",
      isActive: true,
      notes: null,
      bookBalance: 20,
      borrowLoanBalance: 5,
    }
    const prepared = prepareCreditAccounts([{ ...card, accountId: cash.id }], [cash])
    const linked = prepared.cards[0]
    expect(linked?.accountId).toBeTruthy()
    expect(linked?.accountId).not.toBe(cash.id)
    const credit = prepared.accounts.find((account) => account.id === linked?.accountId)
    expect(credit?.kind).toBe("credit")
    expect(credit?.displayName).toBe("Fixture Card")
    const again = prepareCreditAccounts(prepared.cards, prepared.accounts)
    expect(again.cards[0]?.accountId).toBe(linked?.accountId)
    expect(again.accounts.filter((account) => account.kind === "credit")).toHaveLength(1)
  })

  it("writes an edited card name into the card and credit account payload", () => {
    const card = fixtureCard()
    const renamed = { ...card, name: "Fixture Renamed Card" }
    expect(rowFromCard(renamed, ownerId).display_name).toBe("Fixture Renamed Card")
    expect(sameCreditCard(card, renamed)).toBe(false)
    const account: LedgerAccount = {
      id: accountId,
      kind: "credit",
      slug: "fixture-card",
      institution: "Fixture Card",
      productName: "Fixture Card",
      displayName: card.name,
      last4: "0001",
      currency: "HKD",
      isActive: true,
      notes: null,
      bookBalance: null,
      borrowLoanBalance: null,
    }
    const prepared = prepareCreditAccounts([renamed], [account])
    expect(prepared.cards[0]?.name).toBe("Fixture Renamed Card")
    expect(prepared.accounts.find((item) => item.id === accountId)?.displayName).toBe("Fixture Renamed Card")
    expect(rowFromCard(prepared.cards[0]!, ownerId).display_name).toBe("Fixture Renamed Card")
  })

  it("splits cash, investment, and borrow balances from accounts", () => {
    const rows: AccountRow[] = [
      {
        id: "00000000-0000-4000-8000-0000000000e1",
        owner_id: ownerId,
        kind: "cash",
        slug: "hsbc",
        institution: "HSBC",
        product_name: "Checking",
        display_name: "HSBC Checking",
        last4: null,
        currency: "HKD",
        is_active: true,
        notes: null,
        book_balance: "420.5" as unknown as number,
        borrow_loan_balance: null,
      },
      {
        id: "00000000-0000-4000-8000-0000000000e2",
        owner_id: ownerId,
        kind: "investment",
        slug: "ibkr",
        institution: "IBKR",
        product_name: "Brokerage",
        display_name: "IBKR",
        last4: null,
        currency: "HKD",
        is_active: true,
        notes: null,
        book_balance: 80,
        borrow_loan_balance: 15,
      },
      {
        id: accountId,
        owner_id: ownerId,
        kind: "credit",
        slug: "card",
        institution: "Card",
        product_name: "Card",
        display_name: "Fixture Card",
        last4: "0001",
        currency: "HKD",
        is_active: true,
        notes: null,
        book_balance: null,
        borrow_loan_balance: null,
      },
    ]
    const accounts = rows.map((row) => accountFromRow(row)).filter((account): account is LedgerAccount => Boolean(account))
    expect(cashAccountsFrom(accounts)).toEqual([{ id: rows[0]!.id, name: "HSBC Checking", balance: 420.5 }])
    expect(investmentAccountsFrom(accounts)).toEqual([{ id: rows[1]!.id, name: "IBKR", balance: 80 }])
    expect(borrowLoanFrom(accounts)).toBe(15)
    const paid = withCashBalances(accounts, [{ id: rows[0]!.id, name: "HSBC Checking", balance: 400 }])
    expect(paid.find((account) => account.id === rows[0]!.id)?.bookBalance).toBe(400)
    const loan = withBorrowLoan(paid, 25)
    expect(borrowLoanFrom(loan)).toBe(25)
    expect(rowFromAccount(loan[0]!, ownerId).owner_id).toBe(ownerId)
    expect(rowFromAccount(loan[0]!, ownerId)).not.toHaveProperty("user_id")
  })

  it("diffs inserts updates and deletes by id", () => {
    const prev = [fixtureTx]
    const edited = { ...fixtureTx, amount: -20 }
    const added = { ...fixtureTx, id: "00000000-0000-4000-8000-0000000000b2", amount: 8 }
    const { inserted, updated, deleted } = diffById(prev, [edited, added], sameTransaction)
    expect(inserted.map((tx) => tx.id)).toEqual([added.id])
    expect(updated.map((tx) => tx.id)).toEqual([fixtureTx.id])
    expect(deleted).toEqual([])
    const drop = diffById(prev, [], sameTransaction)
    expect(drop.deleted.map((tx) => tx.id)).toEqual([fixtureTx.id])
    const card = fixtureCard()
    expect(sameCreditCard(cardFromRow(rowFromCard(card, ownerId))!, card)).toBe(true)
  })

  it("leaves CI builds on dummy data when env is absent", () => {
    expect(isSupabaseConfigured()).toBe(false)
    expect(routerBasename()).toBeUndefined()
    expect(hongKongTodayIso(new Date("2026-11-30T04:00:00Z"))).toBe("2026-11-30")
  })
})
