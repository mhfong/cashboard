import { describe, expect, it } from "vitest"
import {
  accountFromRow,
  cardFromRow,
  cashAccountsFrom,
  diffById,
  investmentAccountsFrom,
  pendingConfirmationFromRow,
  prepareCreditAccounts,
  rowFromAccount,
  rowFromCard,
  rowFromTransaction,
  sameCreditCard,
  sameTransaction,
  transactionFromRow,
  withCashBalances,
  type AccountRow,
} from "@/os/supabase-map.ts"
import { formatTimeHm } from "@/os/format.ts"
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
      payment_method: "Cash",
      type: "expense",
      status: "Paid",
      exclude_from_chart: false,
      cleaned_description: "fixture meal",
      original_description: "fixture meal",
      currency: "HKD",
    })
    expect(row).not.toHaveProperty("user_id")
    expect(row).not.toHaveProperty("userId")
    expect(row).not.toHaveProperty("source")
    expect(row).not.toHaveProperty("posted_date")
    expect(row).not.toHaveProperty("statement_id")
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

  it("folds Other payment methods to Cash", () => {
    const row = rowFromTransaction({ ...fixtureTx, source: "Other" }, ownerId)
    expect(row.payment_method).toBe("Cash")
  })

  it("links a transaction to the account with the same display name", () => {
    const cash: LedgerAccount = {
      id: accountId,
      kind: "cash",
      slug: "cash",
      institution: "Bank",
      productName: "Cash",
      displayName: "Cash",
      currency: "HKD",
      isActive: true,
      bookBalance: 10,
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
    expect(row.statement_day).toBe(2)
    expect(row.due_day).toBe(20)
    expect(row.borrowed_this_cycle).toBe(0)
    expect(row).not.toHaveProperty("slug")
    expect(row).not.toHaveProperty("unpaid_balance")
    expect(row).not.toHaveProperty("borrow_scheduled")
    expect(row).not.toHaveProperty("statement_date")
    expect(row).not.toHaveProperty("due_date")
    expect(row).not.toHaveProperty("user_id")
    expect(cardFromRow(row, "1999-07-10")).toMatchObject({ ...card, statementDay: 2, dueDay: 20 })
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

  it("round-trips lastPaidDate and lastPaidAmount and compares them in sameCreditCard", () => {
    const card = fixtureCard()
    card.paidThisCycle = true
    card.lastPaidDate = "2027-01-02"
    card.lastPaidAmount = 1234.5
    const row = rowFromCard(card, ownerId)
    expect(row.last_paid_date).toBe("2027-01-02")
    expect(row.last_paid_amount).toBe(1234.5)
    const back = cardFromRow(row, "2027-01-02")
    expect(back?.lastPaidDate).toBe("2027-01-02")
    expect(back?.lastPaidAmount).toBe(1234.5)
    expect(sameCreditCard(card, { ...card, lastPaidDate: "2027-01-03" })).toBe(false)
    expect(sameCreditCard(card, { ...card, lastPaidAmount: 100 })).toBe(false)
  })

  it("round-trips sortOrder on credit cards and detects order changes in sameCreditCard", () => {
    const card = fixtureCard()
    card.sortOrder = 2
    const row = rowFromCard(card, ownerId)
    expect(row.sort_order).toBe(2)
    expect(cardFromRow(row, "1999-07-10")?.sortOrder).toBe(2)
    expect(sameCreditCard(card, { ...card, sortOrder: 1 })).toBe(false)
    expect(sameCreditCard(card, { ...card, sortOrder: 2 })).toBe(true)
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
      currency: "HKD",
      isActive: true,
      bookBalance: 20,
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
      currency: "HKD",
      isActive: true,
      bookBalance: null,
    }
    const prepared = prepareCreditAccounts([renamed], [account])
    expect(prepared.cards[0]?.name).toBe("Fixture Renamed Card")
    expect(prepared.accounts.find((item) => item.id === accountId)?.displayName).toBe("Fixture Renamed Card")
    expect(rowFromCard(prepared.cards[0]!, ownerId).display_name).toBe("Fixture Renamed Card")
  })

  it("splits cash and investment balances from accounts", () => {
    const rows: AccountRow[] = [
      {
        id: "00000000-0000-4000-8000-0000000000e1",
        owner_id: ownerId,
        kind: "cash",
        slug: "hsbc",
        institution: "HSBC",
        product_name: "Checking",
        display_name: "HSBC Checking",
        currency: "HKD",
        is_active: true,
        book_balance: "420.5" as unknown as number,
      },
      {
        id: "00000000-0000-4000-8000-0000000000e2",
        owner_id: ownerId,
        kind: "investment",
        slug: "ibkr",
        institution: "IBKR",
        product_name: "Brokerage",
        display_name: "IBKR",
        currency: "HKD",
        is_active: true,
        book_balance: 80,
      },
      {
        id: accountId,
        owner_id: ownerId,
        kind: "credit",
        slug: "card",
        institution: "Card",
        product_name: "Card",
        display_name: "Fixture Card",
        currency: "HKD",
        is_active: true,
        book_balance: null,
      },
    ]
    const accounts = rows.map((row) => accountFromRow(row)).filter((account): account is LedgerAccount => Boolean(account))
    expect(cashAccountsFrom(accounts)).toEqual([
      { id: rows[0]!.id, poolKey: "saving", name: "HSBC Checking", balance: 420.5 },
    ])
    expect(investmentAccountsFrom(accounts)).toEqual([{ id: rows[1]!.id, name: "IBKR", balance: 80 }])
    const paid = withCashBalances(accounts, [{ id: rows[0]!.id, name: "HSBC Checking", balance: 400 }])
    expect(paid.find((account) => account.id === rows[0]!.id)?.bookBalance).toBe(400)
    expect(rowFromAccount(paid[0]!, ownerId).owner_id).toBe(ownerId)
    expect(rowFromAccount(paid[0]!, ownerId)).not.toHaveProperty("user_id")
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
    expect(sameCreditCard(cardFromRow(rowFromCard(card, ownerId), "1999-07-10")!, card)).toBe(true)
  })

  it("maps pending_transactions rows into iPhone Shortcut confirmation items", () => {
    const item = pendingConfirmationFromRow({
      id: "00000000-0000-4000-8000-0000000000f1",
      owner_id: ownerId,
      source_kind: "shortcut",
      status: "pending",
      type: "expense",
      trans_date: "2026-12-05",
      amount: 48.5,
      description: "McDonald's",
      category: "Food",
      payment_method: "HSBC Red",
    })
    expect(item).toEqual({
      key: "shortcut:00000000-0000-4000-8000-0000000000f1",
      remoteId: "00000000-0000-4000-8000-0000000000f1",
      sourceKind: "shortcut",
      ruleBadge: "iPhone Shortcut",
      date: "2026-12-05",
      description: "McDonald's",
      category: "Food",
      amount: -48.5,
      source: "HSBC Red",
    })
    expect(
      pendingConfirmationFromRow({
        id: "00000000-0000-4000-8000-0000000000f4",
        owner_id: ownerId,
        source_kind: "shortcut",
        status: "pending",
        type: "expense",
        trans_date: "2026-12-23",
        amount: 0,
        description: "The Poet",
        category: "Others",
        payment_method: "MOX",
      })
    ).toEqual({
      key: "shortcut:00000000-0000-4000-8000-0000000000f4",
      remoteId: "00000000-0000-4000-8000-0000000000f4",
      sourceKind: "shortcut",
      ruleBadge: "iPhone Shortcut",
      date: "2026-12-23",
      description: "The Poet",
      category: "Others",
      amount: -0,
      source: "MOX",
    })
    expect(
      pendingConfirmationFromRow({
        id: "00000000-0000-4000-8000-0000000000f5",
        owner_id: ownerId,
        source_kind: "shortcut",
        status: "pending",
        type: "expense",
        trans_date: "2026-12-23",
        amount: 0,
        description: "MTR",
        category: "Transport",
        payment_method: "Octopus",
      })
    ).toBeNull()
    expect(
      pendingConfirmationFromRow({
        id: "00000000-0000-4000-8000-0000000000f3",
        owner_id: ownerId,
        source_kind: "gmail",
        status: "pending",
        type: "income",
        trans_date: "2026-12-05",
        amount: 120,
        description: "Alex",
        category: "Others",
        payment_method: "PayMe",
      })
    ).toEqual({
      key: "gmail:00000000-0000-4000-8000-0000000000f3",
      remoteId: "00000000-0000-4000-8000-0000000000f3",
      sourceKind: "gmail",
      ruleBadge: "Gmail",
      date: "2026-12-05",
      description: "Alex",
      category: "Food",
      amount: 120,
      source: "PayMe",
    })
    expect(
      pendingConfirmationFromRow({
        id: "00000000-0000-4000-8000-0000000000f4",
        owner_id: ownerId,
        source_kind: "shortcut",
        status: "pending",
        type: "expense",
        trans_date: "2026-12-05",
        amount: 32,
        description: "Sample Cafe",
        category: "Food",
        payment_method: "PayMe",
        check_status: "matched",
      })
    ).toMatchObject({
      key: "shortcut:00000000-0000-4000-8000-0000000000f4",
      sourceKind: "shortcut",
      checkStatus: "matched",
    })
    expect(
      pendingConfirmationFromRow({
        id: "00000000-0000-4000-8000-0000000000f5",
        owner_id: ownerId,
        source_kind: "shortcut",
        status: "pending",
        type: "expense",
        trans_date: "2026-12-06",
        amount: 5.9,
        description: "鐵路",
        category: "Others",
        payment_method: "Octopus",
      })
    ).toMatchObject({
      description: "MTR",
      category: "Transport",
      source: "Octopus",
      amount: -5.9,
    })
    expect(
      pendingConfirmationFromRow({
        id: "00000000-0000-4000-8000-0000000000f6",
        owner_id: ownerId,
        source_kind: "shortcut",
        status: "pending",
        type: "expense",
        trans_date: "2026-12-06",
        amount: 6.8,
        description: "巴士",
        category: "Others",
        payment_method: "Octopus",
      })
    ).toMatchObject({
      description: "Bus",
      category: "Transport",
      source: "Octopus",
      amount: -6.8,
    })
    expect(
      pendingConfirmationFromRow({
        id: "00000000-0000-4000-8000-0000000000f7",
        owner_id: ownerId,
        source_kind: "gmail",
        status: "pending",
        type: "expense",
        trans_date: "2026-12-06",
        amount: 133,
        description: "Lando Norris",
        category: "Others",
        payment_method: "PayMe",
      })
    ).toMatchObject({
      description: "Lando Norris",
      category: "Food",
      source: "PayMe",
      amount: -133,
    })
    expect(
      pendingConfirmationFromRow({
        id: "00000000-0000-4000-8000-0000000000f2",
        owner_id: ownerId,
        trans_date: "2026-12-05",
        amount: 0,
        description: "Zero",
        payment_method: "Octopus",
      })
    ).toBeNull()
    expect(
      pendingConfirmationFromRow({
        id: "00000000-0000-4000-8000-0000000000f6",
        owner_id: ownerId,
        source_kind: "shortcut",
        status: "pending",
        type: "expense",
        trans_date: "2026-12-28",
        amount: 32,
        description: "熊茶, 新界葵芳",
        category: "Food",
        payment_method: "Octopus",
      })
    ).toMatchObject({
      description: "熊茶",
      category: "Food",
      source: "Octopus",
      amount: -32,
    })
    expect(
      pendingConfirmationFromRow({
        id: "00000000-0000-4000-8000-0000000000f7",
        owner_id: ownerId,
        source_kind: "shortcut",
        status: "pending",
        type: "expense",
        trans_date: "2026-12-28",
        amount: 386,
        description: "Uniqlo，香港銅鑼灣",
        category: "Entertainment",
        payment_method: "HSBC Red",
      })
    ).toMatchObject({
      description: "Uniqlo",
    })
    expect(
      pendingConfirmationFromRow({
        id: "00000000-0000-4000-8000-0000000000f8",
        owner_id: ownerId,
        source_kind: "shortcut",
        status: "pending",
        type: "expense",
        trans_date: "2026-12-28",
        amount: 3110.11,
        description: "PLAIN-ME CO.,LTD",
        category: "Entertainment",
        payment_method: "HSBC Red",
      })
    ).toMatchObject({
      description: "PLAIN-ME CO.,LTD",
    })
    expect(
      pendingConfirmationFromRow({
        id: "00000000-0000-4000-8000-0000000000f9",
        owner_id: ownerId,
        source_kind: "shortcut",
        status: "pending",
        type: "expense",
        trans_date: "2026-12-28",
        amount: 10,
        description: ", 新界葵芳",
        category: "Food",
        payment_method: "Cash",
      })
    ).toMatchObject({
      description: ", 新界葵芳",
    })
  })

  it("leaves CI builds on dummy data when env is absent", () => {
    expect(isSupabaseConfigured()).toBe(false)
    expect(routerBasename()).toBeUndefined()
    expect(hongKongTodayIso(new Date("2026-11-30T04:00:00Z"))).toBe("2026-11-30")
  })

  it("preserves full created_at timestamps across pending and ledger rows and formats hh:mm in HKT", () => {
    const ts = "2026-12-05T14:23:45.000Z" // 22:23 HKT
    expect(formatTimeHm(ts)).toBe("22:23")
    expect(formatTimeHm("2026-12-05")).toBeNull()

    const pending = pendingConfirmationFromRow({
      id: "00000000-0000-4000-8000-0000000000f5",
      owner_id: ownerId,
      source_kind: "shortcut",
      trans_date: "2026-12-05",
      amount: 48.5,
      description: "Mak s brewery",
      category: "Food",
      payment_method: "MOX",
      created_at: ts,
    })
    expect(pending?.createdAt).toBe(ts)

    const row = rowFromTransaction({ ...fixtureTx, createdAt: ts }, ownerId)
    expect(row.created_at).toBe(ts)
    expect(transactionFromRow({ ...row, created_at: ts })?.createdAt).toBe(ts)
  })
})
