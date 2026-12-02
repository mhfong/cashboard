import { describe, expect, it } from "vitest"
import { parseCreditCardsCsv } from "@/os/credit-cards-import.ts"

const FIXTURE = `id,owner_id,account_id,account_kind,slug,display_name,last4,credit_limit,statement_balance,post_statement_spent,unpaid_balance,statement_date,due_date,paid_this_cycle,max_borrow_credit,borrow_scheduled,borrowed_this_cycle,currency,is_active,created_at,updated_at
fixture-hsbc,fixture-owner,fixture-hsbc-account,credit,cc-hsbc-red,HSBC Red,2952,63000.00,13244.64,3535.59,16780.23,2026-11-12,2026-12-08,false,,,,HKD,true,2026-11-30 12:38:44.572041+00,2026-11-30 12:38:44.572041+00
fixture-mox,fixture-owner,fixture-mox-account,credit,cc-mox,Mox Credit,,69000.00,0.00,4908.31,4908.31,2026-11-01,2026-11-26,true,,,,HKD,true,2026-11-30 12:38:44.572041+00,2026-11-30 12:38:44.572041+00
fixture-skip,fixture-owner,,credit,cc-skip,Skip Me,1111,1,1,0,1,2026-11-01,2026-11-26,false,,,,HKD,true,,
`

describe("parseCreditCardsCsv", () => {
  it("maps ledger credit-card rows onto billing cards and skips owner ids", () => {
    const cards = parseCreditCardsCsv(FIXTURE)
    expect(cards).toHaveLength(2)
    expect(cards.map((card) => card.id)).toEqual(["fixture-hsbc", "fixture-mox"])
    expect(JSON.stringify(cards)).not.toMatch(/fixture-owner/)
    expect(cards[0]).toMatchObject({
      accountId: "fixture-hsbc-account",
      name: "HSBC Red",
      last4: "2952",
      creditLimit: 63000,
      statementBalance: 13244.64,
      postStatementSpent: 3535.59,
      unpaidBalance: 16780.23,
      statementDate: "2026-11-12",
      dueDate: "2026-12-08",
      paidThisCycle: false,
      maxBorrowCredit: 0,
      borrowScheduled: false,
      borrowedThisCycle: false,
      currency: "HKD",
      isActive: true,
    })
    expect(cards[1]).toMatchObject({
      name: "Mox Credit",
      last4: "",
      statementBalance: 0,
      postStatementSpent: 4908.31,
      unpaidBalance: 4908.31,
      paidThisCycle: true,
    })
  })
})
