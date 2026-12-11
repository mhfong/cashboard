import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  accountFromRow,
  cardFromRow,
  transactionFromRow,
  type AccountRow,
  type CreditCardRow,
  type TransactionRow,
} from "@/os/supabase-map.ts"
import {
  fetchRemoteDismissedPendingKeys,
  fetchRemoteUserPreferences,
  loadLedger,
  parseBudgetPlanMeta,
  parseDismissedPendingKeysMeta,
  parseHideAmountsMeta,
  parseOctopusConfigMeta,
  parseRegularExpensesMeta,
  persistCreditCards,
  persistRemoteBudgetPlan,
  persistRemoteDismissedPendingKeys,
  persistRemoteHideAmounts,
  persistRemoteOctopusConfig,
  persistRemoteRegularExpenses,
  requireAffectedRows,
} from "@/os/supabase-sync.ts"
import type { LedgerAccount, Transaction } from "@/os/types.ts"

type PageCall = {
  table: string
  from: number
  to: number
  order: string | null
  ascending: boolean
  ownerId: string | null
}

type Row = { id: string; owner_id: string }

const harness = vi.hoisted(() => ({
  client: null as unknown,
}))

vi.mock("@/os/supabase.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/os/supabase.ts")>()
  return {
    ...actual,
    getSupabase: () => harness.client,
  }
})

const OWNER = "owner-a"
const OTHER = "owner-b"

function pagingClient(
  tables: Record<string, Row[]>,
  options?: { errorAt?: { table: string; from: number } }
) {
  const calls: PageCall[] = []
  return {
    calls,
    from(table: string) {
      let ownerId: string | null = null
      let order: string | null = null
      let ascending = true
      const builder = {
        select() {
          return builder
        },
        eq(column: string, value: string) {
          if (column === "owner_id") ownerId = value
          return builder
        },
        order(column: string, opts?: { ascending?: boolean }) {
          order = column
          ascending = opts?.ascending !== false
          return builder
        },
        range(from: number, to: number) {
          calls.push({ table, from, to, order, ascending, ownerId })
          if (options?.errorAt?.table === table && options.errorAt.from === from) {
            return Promise.resolve({ data: null, error: { message: "page failed" } })
          }
          const matched = (tables[table] ?? []).filter((row) => ownerId == null || row.owner_id === ownerId)
          const ordered = order
            ? [...matched].sort((a, b) => {
                const diff = String(a[order as keyof Row] ?? "").localeCompare(String(b[order as keyof Row] ?? ""))
                return ascending ? diff : -diff
              })
            : matched
          return Promise.resolve({ data: ordered.slice(from, to + 1), error: null })
        },
      }
      return builder
    },
  }
}

function txRow(index: number, ownerId = OWNER): TransactionRow {
  return {
    id: `tx-${String(index).padStart(4, "0")}`,
    owner_id: ownerId,
    account_id: null,
    external_id: null,
    payment_method: "Cash",
    account_kind: null,
    type: "expense",
    status: "Paid",
    trans_date: index % 2 === 0 ? "1999-06-02" : "1999-06-01",
    amount: 1,
    currency: "HKD",
    original_description: `fixture ${index}`,
    cleaned_description: `fixture ${index}`,
    category: "Food",
    exclude_from_chart: false,
    match_group_id: null,
  }
}

function accountRow(index: number, ownerId = OWNER): AccountRow {
  return {
    id: `acct-${String(index).padStart(4, "0")}`,
    owner_id: ownerId,
    kind: "cash",
    slug: `fixture-cash-${index}`,
    institution: "Fixture",
    product_name: "Cash",
    display_name: `Fixture cash ${index}`,
    currency: "HKD",
    is_active: true,
    book_balance: 1,
  }
}

function cardRow(index: number, ownerId = OWNER): CreditCardRow {
  return {
    id: `card-${String(index).padStart(4, "0")}`,
    owner_id: ownerId,
    account_id: `acct-${String(index).padStart(4, "0")}`,
    account_kind: "credit",
    display_name: `Fixture card ${index}`,
    credit_limit: 0,
    statement_balance: 0,
    post_statement_spent: 0,
    statement_day: 1,
    due_day: 15,
    paid_this_cycle: false,
    max_borrow_credit: 0,
    borrowed_this_cycle: 0,
    currency: "HKD",
    is_active: true,
  }
}

function present<T>(value: T | null): value is T {
  return value != null
}

function byId<T extends { id: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.id.localeCompare(b.id))
}

function newestFirst(rows: Transaction[]): Transaction[] {
  return [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
}

const PAGE_SIZE = 1000

function expectPaged(calls: PageCall[], table: string, rowCount: number) {
  const ranges = calls.filter((call) => call.table === table)
  const expectedPages = Math.floor(rowCount / PAGE_SIZE) + 1
  expect(ranges).toHaveLength(expectedPages)
  ranges.forEach((call, index) => {
    expect(call).toMatchObject({
      from: index * PAGE_SIZE,
      to: index * PAGE_SIZE + PAGE_SIZE - 1,
      order: "id",
      ascending: true,
      ownerId: OWNER,
    })
  })
}

function recordingClient() {
  const writes: { table: string; rows: Record<string, unknown>[]; onConflict?: string }[] = []
  return {
    writes,
    from(table: string) {
      return {
        upsert(rows: Record<string, unknown>[], options?: { onConflict?: string }) {
          writes.push({ table, rows, onConflict: options?.onConflict })
          return {
            select: () => Promise.resolve({ data: rows.map((row) => ({ id: String(row.id) })), error: null }),
          }
        },
        delete() {
          const chain = {
            eq: () => chain,
            in: () => chain,
            select: () => Promise.resolve({ data: [], error: null }),
          }
          return chain
        },
      }
    },
  }
}

describe("credit card upsert", () => {
  beforeEach(() => {
    harness.client = null
  })

  it("omits generated account_kind from the credit_cards payload", async () => {
    const client = recordingClient()
    harness.client = client
    const account: LedgerAccount = {
      id: "acct-0001",
      kind: "credit",
      slug: "fixture-card",
      institution: "Fixture",
      productName: "Fixture Card",
      displayName: "Fixture Card",
      currency: "HKD",
      isActive: true,
      bookBalance: null,
    }
    const prev = cardFromRow(cardRow(1))
    if (!prev) throw new Error("fixture card did not map")
    const next = {
      ...prev,
      creditLimit: 1500.5,
      statementBalance: 10.25,
      postStatementSpent: 0.5,
      unpaidBalance: 10.75,
      maxBorrowCredit: 250.75,
    }

    await persistCreditCards(OWNER, [prev], [next], [account])

    const cardWrite = client.writes.find((write) => write.table === "credit_cards")
    expect(cardWrite?.onConflict).toBe("id")
    expect(cardWrite?.rows).toHaveLength(1)
    expect(cardWrite?.rows[0]).not.toHaveProperty("account_kind")
    expect(cardWrite?.rows[0]).toMatchObject({
      id: prev.id,
      account_id: prev.accountId,
      credit_limit: 1500.5,
      statement_balance: 10.25,
      post_statement_spent: 0.5,
      max_borrow_credit: 250.75,
    })
    expect(client.writes.find((write) => write.table === "accounts")?.rows[0]).not.toHaveProperty("account_kind")
    expect(client.writes.some((write) => write.table === "transactions")).toBe(false)
  })
})

describe("ledger write acknowledgement", () => {
  it("accepts a write only when every row comes back", () => {
    expect(() => requireAffectedRows([{ id: "a" }, { id: "b" }], 2)).not.toThrow()
  })

  it("rejects a write that updates no rows", () => {
    expect(() => requireAffectedRows([], 1)).toThrow(/Could not save to your ledger/)
    expect(() => requireAffectedRows(null, 1)).toThrow(/Could not save to your ledger/)
  })
})

describe("loadLedger pagination", () => {
  beforeEach(() => {
    harness.client = null
  })

  it("returns an empty snapshot when Supabase is not configured", async () => {
    await expect(loadLedger(OWNER)).resolves.toEqual({
      accounts: [],
      transactions: [],
      creditCards: [],
    })
  })

  it("assembles every page past the 1000-row cap", async () => {
    const transactions = Array.from({ length: PAGE_SIZE + 1 }, (_, index) => txRow(index))
    const accounts = Array.from({ length: PAGE_SIZE }, (_, index) => accountRow(PAGE_SIZE - 1 - index))
    const creditCards = [cardRow(0)]
    transactions.push(txRow(PAGE_SIZE + 1, OTHER))
    accounts.push(accountRow(PAGE_SIZE, OTHER))
    const client = pagingClient({
      transactions,
      accounts,
      credit_cards: creditCards,
    })
    harness.client = client

    const ledger = await loadLedger(OWNER)

    const ownedTransactions = transactions.filter((row) => row.owner_id === OWNER)
    const ownedAccounts = accounts.filter((row) => row.owner_id === OWNER)
    expect(ledger.transactions).toEqual(
      newestFirst(ownedTransactions.map((row) => transactionFromRow(row)).filter(present))
    )
    expect(ledger.transactions[0]?.id).toBe(`tx-${String(PAGE_SIZE).padStart(4, "0")}`)
    expect(ledger.transactions.some((row) => row.id === `tx-${String(PAGE_SIZE + 1).padStart(4, "0")}`)).toBe(false)
    expect(ledger.accounts).toEqual(byId(ownedAccounts.map((row) => accountFromRow(row)).filter(present)))
    expect(ledger.creditCards).toEqual(creditCards.map((row) => cardFromRow(row)).filter(present))
    expectPaged(client.calls, "transactions", ownedTransactions.length)
    expectPaged(client.calls, "accounts", ownedAccounts.length)
    expectPaged(client.calls, "credit_cards", creditCards.length)
  })

  it("rejects the load when a later page fails", async () => {
    const client = pagingClient(
      {
        transactions: Array.from({ length: PAGE_SIZE + 1 }, (_, index) => txRow(index)),
        accounts: [accountRow(0)],
        credit_cards: [cardRow(0)],
      },
      { errorAt: { table: "transactions", from: PAGE_SIZE } }
    )
    harness.client = client

    await expect(loadLedger(OWNER)).rejects.toThrow(/Couldn't load ledger/)
    expect(client.calls.filter((call) => call.table === "transactions").map((call) => call.from)).toEqual([
      0,
      PAGE_SIZE,
    ])
  })

  it("fetches and persists dismissed pending keys via Supabase user_metadata", async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: {
        user: {
          user_metadata: {
            dismissed_pending_keys: ["monthly-bill:2026-12:clubsim", "monthly-bill:2026-12:clubsim", ""],
          },
        },
      },
      error: null,
    })
    const updateUser = vi.fn().mockResolvedValue({ data: { user: {} }, error: null })
    harness.client = { auth: { getUser, updateUser } }

    expect(parseDismissedPendingKeysMeta({})).toBeNull()
    expect(parseDismissedPendingKeysMeta({ dismissed_pending_keys: [] })).toEqual([])
    expect(await fetchRemoteDismissedPendingKeys()).toEqual(["monthly-bill:2026-12:clubsim"])

    const ok = await persistRemoteDismissedPendingKeys([
      "monthly-bill:2026-12:clubsim",
      "monthly-bill-cbf:2026-12:icloud",
      "monthly-bill:2026-12:clubsim",
    ])
    expect(ok).toBe(true)
    expect(updateUser).toHaveBeenCalledWith({
      data: {
        dismissed_pending_keys: [
          "monthly-bill:2026-12:clubsim",
          "monthly-bill-cbf:2026-12:icloud",
        ],
      },
    })
  })

  it("fetches and persists hide_amounts preference via Supabase user_metadata", async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: {
        user: {
          user_metadata: {
            dismissed_pending_keys: [],
            hide_amounts: true,
          },
        },
      },
      error: null,
    })
    const updateUser = vi.fn().mockResolvedValue({ data: { user: {} }, error: null })
    harness.client = { auth: { getUser, updateUser } }

    expect(parseHideAmountsMeta({})).toBeNull()
    expect(parseHideAmountsMeta({ hide_amounts: false })).toBe(false)
    expect(parseOctopusConfigMeta({ octopus_pool_config: { linkedCardId: "cc-1", autoAddAmount: 250 } })).toEqual({
      linkedCardId: "cc-1",
      autoAddAmount: 250,
    })
    expect(await fetchRemoteUserPreferences()).toEqual({
      dismissedPendingKeys: [],
      hideAmounts: true,
      octopusConfig: null,
      regularExpenses: null,
      budgetPlan: null,
    })

    const okReg = await persistRemoteRegularExpenses([
      { id: "r1", description: "Pay to parent", category: "Home", dayOfMonth: 28, amount: 8000, source: "FPS" },
    ])
    expect(okReg).toBe(true)
    expect(parseRegularExpensesMeta({
      regular_expenses: [
        { id: "r1", description: "Pay to parent", category: "Home", dayOfMonth: 28, amount: 8000, source: "FPS" },
      ],
    })).toEqual([
      { id: "r1", description: "Pay to parent", category: "Home", dayOfMonth: 28, amount: 8000, source: "FPS" },
    ])

    const samplePlan = {
      categories: {
        Food: { mode: "budget" as const, goal: 5000, limit: 6500, fixedEstimate: null },
        Transport: { mode: "fixed" as const, goal: null, limit: null, fixedEstimate: 1800 },
      },
      incomeMode: "auto" as const,
      customMonthlyIncome: null,
      minMonthlySaving: 18500,
      horizonMonths: 6 as const,
      basis: "savings" as const,
    }
    const okBudget = await persistRemoteBudgetPlan(samplePlan)
    expect(okBudget).toBe(true)
    expect(parseBudgetPlanMeta({ budget_plan: samplePlan })).toEqual(samplePlan)

    const ok = await persistRemoteHideAmounts(true)
    expect(ok).toBe(true)
    expect(updateUser).toHaveBeenCalledWith({
      data: { hide_amounts: true },
    })

    const okOcto = await persistRemoteOctopusConfig({ linkedCardId: "cc-1", autoAddAmount: 250 })
    expect(okOcto).toBe(true)
    expect(updateUser).toHaveBeenCalledWith({
      data: { octopus_pool_config: { linkedCardId: "cc-1", autoAddAmount: 250 } },
    })
  })
})
