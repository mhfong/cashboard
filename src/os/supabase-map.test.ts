import { describe, expect, it } from "vitest"
import {
  cardFromRow,
  diffById,
  rowFromCard,
  rowFromTransaction,
  sameCreditCard,
  sameTransaction,
  transactionFromRow,
} from "@/os/supabase-map.ts"
import { hongKongTodayIso, isSupabaseConfigured, routerBasename } from "@/os/supabase.ts"
import type { CreditCard, Transaction } from "@/os/types.ts"

const userId = "00000000-0000-4000-8000-000000000001"

const fixtureTx: Transaction = {
  id: "fixture-tx-1",
  date: "1999-07-01",
  description: "fixture meal",
  category: "Food",
  status: "Paid",
  amount: -12.5,
  source: "Cash",
  excludeFromChart: false,
}

describe("supabase mapping", () => {
  it("round-trips a fixture expense onto snake_case ledger columns", () => {
    const row = rowFromTransaction(fixtureTx, userId)
    expect(row).toMatchObject({
      id: "fixture-tx-1",
      user_id: userId,
      amount: 12.5,
      category: "Food",
      date: "1999-07-01",
      payment_method: "Cash",
      type: "expense",
      exclude_from_chart: false,
    })
    expect(row).not.toHaveProperty("userId")
    const back = transactionFromRow(row)
    expect(back).toMatchObject({
      id: "fixture-tx-1",
      date: "1999-07-01",
      category: "Food",
      amount: -12.5,
      source: "Cash",
      status: "Paid",
    })
  })

  it("keeps Other payment methods as the ledger value Others", () => {
    const row = rowFromTransaction({ ...fixtureTx, source: "Other" }, userId)
    expect(row.payment_method).toBe("Others")
  })

  it("round-trips a credit card without dummy last-4 fallbacks", () => {
    const card: CreditCard = {
      id: "cc-fixture",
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
    }
    const row = rowFromCard(card, userId)
    expect(row.user_id).toBe(userId)
    expect(row.credit_limit).toBe(1000)
    expect(cardFromRow(row)).toMatchObject(card)
  })

  it("diffs inserts updates and deletes by id", () => {
    const prev = [fixtureTx]
    const edited = { ...fixtureTx, amount: -20 }
    const added = { ...fixtureTx, id: "fixture-tx-2", amount: 8 }
    const { inserted, updated, deleted } = diffById(prev, [edited, added], sameTransaction)
    expect(inserted.map((tx) => tx.id)).toEqual(["fixture-tx-2"])
    expect(updated.map((tx) => tx.id)).toEqual(["fixture-tx-1"])
    expect(deleted).toEqual([])
    const drop = diffById(prev, [], sameTransaction)
    expect(drop.deleted.map((tx) => tx.id)).toEqual(["fixture-tx-1"])
    expect(sameCreditCard(cardFromRow(rowFromCard({
      id: "cc-fixture",
      name: "Fixture Card",
      last4: "0001",
      creditLimit: 1,
      statementBalance: 0,
      postStatementSpent: 0,
      unpaidBalance: 0,
      statementDate: "1999-07-02",
      dueDate: "1999-07-20",
      maxBorrowCredit: 0,
      paidThisCycle: false,
      borrowScheduled: false,
      borrowedThisCycle: false,
    }, userId))!, cardFromRow(rowFromCard({
      id: "cc-fixture",
      name: "Fixture Card",
      last4: "0001",
      creditLimit: 1,
      statementBalance: 0,
      postStatementSpent: 0,
      unpaidBalance: 0,
      statementDate: "1999-07-02",
      dueDate: "1999-07-20",
      maxBorrowCredit: 0,
      paidThisCycle: false,
      borrowScheduled: false,
      borrowedThisCycle: false,
    }, userId))!)).toBe(true)
  })

  it("leaves CI builds on dummy data when env is absent", () => {
    expect(isSupabaseConfigured()).toBe(false)
    expect(routerBasename()).toBeUndefined()
    expect(hongKongTodayIso(new Date("2026-11-30T04:00:00Z"))).toBe("2026-11-30")
  })
})
