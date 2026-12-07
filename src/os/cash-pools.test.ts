import { describe, expect, it } from "vitest"
import type { ActionHistoryEntry } from "@/os/action-history.ts"
import {
  applyCashPoolDeltas,
  buildPoolTransactionLog,
  ensureCashPoolLedgerAccounts,
  getCashPoolBalance,
  isAllowedPoolTransfer,
  planEditTransactionCashEffects,
  planNewTransactionsCashEffects,
  poolKeyForAccount,
} from "@/os/cash-pools.ts"
import { linkedAccount } from "@/os/supabase-map.ts"
import type { CashAccount, CreditCard, LedgerAccount, Transaction } from "@/os/types.ts"

const samplePools: CashAccount[] = [
  { id: "pool-saving", poolKey: "saving", name: "Saving Account", balance: 10000 },
  { id: "pool-octopus", poolKey: "octopus", name: "Octopus", balance: 100 },
  { id: "pool-payme", poolKey: "payme", name: "PayMe", balance: 80 },
  { id: "pool-cash", poolKey: "cash", name: "Real Cash", balance: 200 },
]

const hsbcCard: CreditCard = {
  id: "cc-hsbc",
  accountId: "acc-hsbc",
  name: "HSBC Red",
  creditLimit: 50000,
  statementBalance: 1000,
  postStatementSpent: 200,
  unpaidBalance: 1200,
  statementDate: "2026-12-01",
  dueDate: "2026-12-20",
  maxBorrowCredit: 10000,
  paidThisCycle: false,
  borrowScheduled: false,
  borrowedThisCycle: false,
}

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-1",
    date: "2026-12-06",
    description: "Test",
    category: "Food",
    status: "Paid",
    amount: -50,
    source: "FPS",
    createdAt: "2026-12-06T06:00:00.000Z",
    ...overrides,
  }
}

describe("cash pools logic", () => {
  it("enforces allowed transfer paths between Saving Account, PayMe, and Real Cash", () => {
    expect(isAllowedPoolTransfer("saving", "cash")).toBe(true)
    expect(isAllowedPoolTransfer("cash", "saving")).toBe(true)
    expect(isAllowedPoolTransfer("saving", "payme")).toBe(true)
    expect(isAllowedPoolTransfer("payme", "saving")).toBe(true)
    expect(isAllowedPoolTransfer("payme", "cash")).toBe(false)
    expect(isAllowedPoolTransfer("octopus", "saving")).toBe(false)
    expect(isAllowedPoolTransfer("saving", "octopus")).toBe(false)
  })

  it("preserves existing primary savings account and adds missing 0-balance pools", () => {
    const existing: LedgerAccount[] = [
      {
        id: "acc-existing",
        kind: "cash",
        slug: "hsbc-savings",
        institution: "HSBC",
        productName: "Statement Savings",
        displayName: "HSBC HKD Statement Savings",
        currency: "HKD",
        isActive: true,
        bookBalance: 41551.93,
      },
    ]
    let seq = 1
    const ensured = ensureCashPoolLedgerAccounts(existing, () => `new-${seq++}`)
    expect(ensured.added).toBe(true)
    expect(ensured.accounts).toHaveLength(4)
    expect(ensured.accounts.map((a) => poolKeyForAccount(a))).toEqual([
      "saving",
      "octopus",
      "payme",
      "cash",
    ])
    expect(ensured.accounts[0]?.bookBalance).toBe(41551.93)
    expect(ensured.accounts.slice(1).every((a) => a.bookBalance === 0)).toBe(true)

    // Linked account routes each payment method to its dedicated pool
    expect(linkedAccount(makeTx({ source: "FPS" }), ensured.accounts)?.id).toBe("acc-existing")
    expect(linkedAccount(makeTx({ source: "Octopus" }), ensured.accounts)?.slug).toMatch(/^pool-octopus-/)
    expect(linkedAccount(makeTx({ source: "PayMe" }), ensured.accounts)?.slug).toMatch(/^pool-payme-/)
    expect(linkedAccount(makeTx({ source: "Cash" }), ensured.accounts)?.slug).toMatch(/^pool-cash-/)
  })

  it("blocks Cash expense when Real Cash pool is insufficient and allows when sufficient", () => {
    const blocked = planNewTransactionsCashEffects({
      incomingTxs: [makeTx({ source: "Cash", amount: -250 })],
      existingTransactions: [],
      cashAccounts: samplePools,
      creditCards: [hsbcCard],
      octopusConfig: { linkedCardId: hsbcCard.id, autoAddAmount: 500 },
    })
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) {
      expect(blocked.availableCash).toBe(200)
      expect(blocked.requiredCash).toBe(250)
    }

    const allowed = planNewTransactionsCashEffects({
      incomingTxs: [makeTx({ source: "Cash", amount: -200 })],
      existingTransactions: [],
      cashAccounts: samplePools,
      creditCards: [hsbcCard],
      octopusConfig: { linkedCardId: hsbcCard.id, autoAddAmount: 500 },
    })
    expect(allowed.ok).toBe(true)
  })

  it("auto tops up PayMe exact shortfall from Saving Account with no extra transaction", () => {
    const plan = planNewTransactionsCashEffects({
      incomingTxs: [makeTx({ source: "PayMe", amount: -135.5 })],
      existingTransactions: [],
      cashAccounts: samplePools,
      creditCards: [hsbcCard],
      octopusConfig: { linkedCardId: hsbcCard.id, autoAddAmount: 500 },
    })
    expect(plan.ok).toBe(true)
    if (plan.ok) {
      expect(plan.extraTxs).toEqual([])
      expect(plan.extraCashDeltas).toEqual({
        saving: -55.5,
        payme: 55.5,
      })
      const after = applyCashPoolDeltas(samplePools, {
        saving: -55.5,
        payme: 55.5 - 135.5,
      })
      expect(getCashPoolBalance(after, "payme")).toBe(0)
      expect(getCashPoolBalance(after, "saving")).toBe(9944.5)
    }
  })

  it("auto adds value to Octopus in multiples of configured amount and logs excluded card expense", () => {
    const plan = planNewTransactionsCashEffects({
      incomingTxs: [makeTx({ source: "Octopus", amount: -750 })],
      existingTransactions: [],
      cashAccounts: samplePools,
      creditCards: [hsbcCard],
      octopusConfig: { linkedCardId: hsbcCard.id, autoAddAmount: 500 },
    })
    expect(plan.ok).toBe(true)
    if (plan.ok) {
      // Octopus had 100, needs 750 -> shortfall 650 -> 2x 500 = 1000
      expect(plan.extraCashDeltas).toEqual({ octopus: 1000 })
      expect(plan.extraTxs).toHaveLength(1)
      expect(plan.extraTxs[0]).toMatchObject({
        source: "HSBC Red",
        amount: -1000,
        status: "Pending",
        excludeFromChart: true,
        description: "Octopus Auto Add Value (×2)",
      })
    }
  })

  it("blocks editing an expense to Cash when Real Cash is insufficient, but allows description-only edits", () => {
    const existingCashTx = makeTx({ source: "Cash", amount: -150 })
    const lowPools = applyCashPoolDeltas(samplePools, { cash: -150 }) // 50 left
    const renameOnly = planEditTransactionCashEffects({
      before: existingCashTx,
      after: { ...existingCashTx, description: "Renamed" },
      existingTransactions: [existingCashTx],
      cashAccounts: lowPools,
      creditCards: [hsbcCard],
      octopusConfig: { linkedCardId: hsbcCard.id, autoAddAmount: 500 },
    })
    expect(renameOnly.ok).toBe(true)

    const overIncrease = planEditTransactionCashEffects({
      before: existingCashTx,
      after: { ...existingCashTx, amount: -250 }, // needs 100 more, only 50 left
      existingTransactions: [existingCashTx],
      cashAccounts: lowPools,
      creditCards: [hsbcCard],
      octopusConfig: { linkedCardId: hsbcCard.id, autoAddAmount: 500 },
    })
    expect(overIncrease.ok).toBe(false)
  })

  it("builds per-pool transaction logs for the last 1 day including inter-pool transfers, auto top-ups, and AAVS", () => {
    const txs: Transaction[] = [
      makeTx({ id: "tx-old", source: "FPS", amount: -50, description: "Old Expense", date: "2026-12-04", createdAt: "2026-12-04T01:00:00.000Z" }),
      makeTx({ id: "tx-fps", source: "FPS", amount: -100, description: "Gym", date: "2026-12-05", createdAt: "2026-12-05T01:00:00.000Z" }),
      makeTx({ id: "tx-payme", source: "PayMe", amount: -200, description: "PayMe Dinner", date: "2026-12-06", createdAt: "2026-12-06T02:00:00.000Z" }),
      makeTx({ id: "tx-oct", source: "Octopus", amount: -600, description: "MTR", date: "2026-12-06", createdAt: "2026-12-06T03:00:00.000Z" }),
      makeTx({
        id: "tx-aavs",
        source: "HSBC Red",
        amount: -500,
        status: "Pending",
        description: "Octopus Auto Add Value",
        date: "2026-12-06",
        createdAt: "2026-12-06T02:59:59.000Z",
        excludeFromChart: true,
      }),
    ]
    const history: ActionHistoryEntry[] = [
      {
        id: "act-old",
        label: "Old Transfer",
        status: "applied",
        createdAt: "2026-12-04T01:30:00.000Z",
        action: { type: "pool-transfer", from: "saving", to: "cash", amount: 888 },
      },
      {
        id: "act-1",
        label: "Cash Pool Transfer",
        status: "applied",
        createdAt: "2026-12-06T01:30:00.000Z",
        action: { type: "pool-transfer", from: "saving", to: "cash", amount: 500 },
      },
      {
        id: "act-2",
        label: "Transaction Added",
        status: "applied",
        createdAt: "2026-12-06T02:00:00.000Z",
        action: {
          type: "tx-add",
          tx: txs[2]!,
          extraCashDeltas: { saving: -120, payme: 120 },
        },
      },
      {
        id: "act-3",
        label: "Undone Transfer",
        status: "undone",
        createdAt: "2026-12-06T04:00:00.000Z",
        action: { type: "pool-transfer", from: "saving", to: "payme", amount: 999 },
      },
    ]

    const savingLog = buildPoolTransactionLog("saving", txs, history, "2026-12-06")
    expect(savingLog.map((e) => [e.description, e.amount])).toEqual([
      ["PayMe Auto Top-up", -120],
      ["Transfer to Real Cash", -500],
      ["Gym", -100],
    ])

    const cashLog = buildPoolTransactionLog("cash", txs, history, "2026-12-06")
    expect(cashLog.map((e) => [e.description, e.amount])).toEqual([
      ["Transfer from Saving Account", 500],
    ])

    const paymeLog = buildPoolTransactionLog("payme", txs, history, "2026-12-06")
    expect(paymeLog.map((e) => [e.description, e.amount])).toEqual([
      ["PayMe Dinner", -200],
      ["Auto Top-up from Saving Account", 120],
    ])

    const octoLog = buildPoolTransactionLog("octopus", txs, history, "2026-12-06")
    expect(octoLog.map((e) => [e.description, e.amount])).toEqual([
      ["MTR", -600],
      ["Octopus Auto Add Value (HSBC Red)", 500],
    ])
  })
})
