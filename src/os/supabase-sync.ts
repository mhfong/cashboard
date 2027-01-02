import {
  MAX_ACTION_HISTORY,
  actionHistoryFromRow,
  rowFromActionHistory,
  type ActionHistoryEntry,
  type ActionHistoryRow,
  type ActionHistoryStatus,
} from "@/os/action-history.ts"
import { DEFAULT_OCTOPUS_AUTO_ADD_AMOUNT, roundCents } from "@/os/cash-pools.ts"
import { getSupabase } from "@/os/supabase.ts"
import {
  accountFromRow,
  cardFromRow,
  diffById,
  pendingConfirmationFromRow,
  prepareCreditAccounts,
  rowFromAccount,
  rowFromCard,
  rowFromCreditAccount,
  rowFromTransaction,
  sameAccount,
  sameCreditCard,
  sameTransaction,
  transactionFromRow,
  type AccountRow,
  type CreditCardRow,
  type PendingTransactionRow,
  type TransactionRow,
} from "@/os/supabase-map.ts"
import type { PendingConfirmation } from "@/os/pending-confirmations.ts"
import { normalizeBudgetPlan } from "@/os/budget-plan.ts"
import { compareTransactionsNewestFirst } from "@/os/tx-list.ts"
import type { BudgetPlan, CreditCard, LedgerAccount, OctopusPoolConfig, RegularExpense, Transaction } from "@/os/types.ts"

export type LedgerSnapshot = {
  accounts: LedgerAccount[]
  transactions: Transaction[]
  creditCards: CreditCard[]
}

function saveError(): Error {
  return new Error("Could not save to your ledger. Try again.")
}

// An RLS-filtered upsert or delete can return no error and zero rows.
export function requireAffectedRows(data: unknown, expected: number): void {
  if (!Array.isArray(data) || data.length !== expected) throw saveError()
}

async function upsertRows<T extends { id: string }>(
  supabase: NonNullable<ReturnType<typeof getSupabase>>,
  table: "accounts" | "credit_cards" | "transactions",
  rows: T[]
): Promise<void> {
  if (!rows.length) return
  const { data, error } = await supabase.from(table).upsert(rows, { onConflict: "id" }).select("id")
  if (error) throw saveError()
  requireAffectedRows(data, rows.length)
}

async function deleteRows(
  supabase: NonNullable<ReturnType<typeof getSupabase>>,
  table: "accounts" | "credit_cards" | "transactions",
  userId: string,
  ids: string[]
): Promise<void> {
  if (!ids.length) return
  const { data, error } = await supabase.from(table).delete().eq("owner_id", userId).in("id", ids).select("id")
  if (error) throw saveError()
  requireAffectedRows(data, ids.length)
}

function loadError(): Error {
  return new Error("Couldn't load ledger.")
}

// PostgREST returns at most 1000 rows when a select does not set its own range.
const PAGE_SIZE = 1000

type LedgerTable = "accounts" | "credit_cards" | "transactions"

async function fetchAllRows(
  supabase: NonNullable<ReturnType<typeof getSupabase>>,
  table: LedgerTable,
  userId: string
): Promise<unknown[]> {
  const rows: unknown[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq("owner_id", userId)
      .order("id")
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw loadError()
    const page = Array.isArray(data) ? data : []
    rows.push(...page)
    if (page.length < PAGE_SIZE) return rows
  }
}

export async function loadLedger(userId: string): Promise<LedgerSnapshot> {
  const supabase = getSupabase()
  if (!supabase) return { accounts: [], transactions: [], creditCards: [] }
  const [accountRows, cardRows, txRows] = await Promise.all([
    fetchAllRows(supabase, "accounts", userId),
    fetchAllRows(supabase, "credit_cards", userId),
    fetchAllRows(supabase, "transactions", userId),
  ])
  const accounts = (accountRows as AccountRow[])
    .map((row) => accountFromRow(row))
    .filter((account): account is LedgerAccount => Boolean(account))
  const creditCards = (cardRows as CreditCardRow[])
    .map((row) => cardFromRow(row))
    .filter((card): card is CreditCard => Boolean(card))
    .sort((a, b) => {
      const ao = a.sortOrder ?? Number.MAX_SAFE_INTEGER
      const bo = b.sortOrder ?? Number.MAX_SAFE_INTEGER
      if (ao !== bo) return ao - bo
      return a.id.localeCompare(b.id)
    })
  const transactions = (txRows as TransactionRow[])
    .map((row) => transactionFromRow(row))
    .filter((tx): tx is Transaction => Boolean(tx))
    .sort(compareTransactionsNewestFirst)
  return { accounts, transactions, creditCards }
}

export async function persistAccounts(
  userId: string,
  prev: LedgerAccount[],
  next: LedgerAccount[]
): Promise<void> {
  const supabase = getSupabase()
  if (!supabase || prev === next) return
  const { inserted, updated, deleted } = diffById(prev, next, sameAccount)
  await upsertRows(supabase, "accounts", [...inserted, ...updated].map((account) => rowFromAccount(account, userId)))
  await deleteRows(supabase, "accounts", userId, deleted.map((account) => account.id))
}

export async function persistTransactions(
  userId: string,
  prev: Transaction[],
  next: Transaction[],
  accounts: LedgerAccount[]
): Promise<void> {
  const supabase = getSupabase()
  if (!supabase || prev === next) return
  const { inserted, updated, deleted } = diffById(prev, next, sameTransaction)
  await upsertRows(supabase, "transactions", [...inserted, ...updated].map((tx) => rowFromTransaction(tx, userId, accounts)))
  await deleteRows(supabase, "transactions", userId, deleted.map((tx) => tx.id))
}

export async function persistCreditCards(
  userId: string,
  prev: CreditCard[],
  next: CreditCard[],
  accounts: LedgerAccount[]
): Promise<LedgerAccount[]> {
  const supabase = getSupabase()
  const prepared = prepareCreditAccounts(next, accounts)
  if (!supabase || (prev === next && prepared.cards === next)) return prepared.accounts
  const { inserted, updated, deleted } = diffById(prev, prepared.cards, sameCreditCard)
  const touched = new Set(
    [...inserted, ...updated].map((card) => card.accountId).filter((id): id is string => Boolean(id))
  )
  await upsertRows(
    supabase,
    "accounts",
    prepared.accounts.filter((account) => touched.has(account.id)).map((account) => rowFromCreditAccount(account, userId))
  )
  await upsertRows(supabase, "credit_cards", [...inserted, ...updated].map((card) => rowFromCard(card, userId)))
  await deleteRows(supabase, "credit_cards", userId, deleted.map((card) => card.id))
  return prepared.accounts
}

export async function fetchPendingInbox(userId: string): Promise<PendingConfirmation[]> {
  const supabase = getSupabase()
  if (!supabase || !userId) return []
  const { data, error } = await supabase
    .from("pending_transactions")
    .select("*")
    .eq("owner_id", userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
  if (error || !Array.isArray(data)) return []
  return (data as PendingTransactionRow[])
    .map((row) => pendingConfirmationFromRow(row))
    .filter((item): item is PendingConfirmation => Boolean(item))
}

export async function updatePendingInboxStatus(
  userId: string,
  ids: string[],
  status: "pending" | "confirmed" | "dismissed"
): Promise<void> {
  const supabase = getSupabase()
  if (!supabase || !userId || !ids.length) return
  const resolvedAt = status === "pending" ? null : new Date().toISOString()
  const { error } = await supabase
    .from("pending_transactions")
    .update({ status, resolved_at: resolvedAt })
    .eq("owner_id", userId)
    .in("id", ids)
  if (error) throw saveError()
}

export function parseDismissedPendingKeysMeta(meta: unknown): string[] | null {
  if (!meta || typeof meta !== "object") return null
  const raw = (meta as Record<string, unknown>).dismissed_pending_keys
  if (!Array.isArray(raw)) return null
  return [
    ...new Set(
      raw
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    ),
  ]
}

export function parseHideAmountsMeta(meta: unknown): boolean | null {
  if (!meta || typeof meta !== "object") return null
  const raw = (meta as Record<string, unknown>).hide_amounts
  return typeof raw === "boolean" ? raw : null
}

export function parseOctopusConfigMeta(meta: unknown): OctopusPoolConfig | null {
  if (!meta || typeof meta !== "object") return null
  const raw = (meta as Record<string, unknown>).octopus_pool_config
  if (!raw || typeof raw !== "object") return null
  const rec = raw as Record<string, unknown>
  const linkedCardId =
    typeof rec.linkedCardId === "string" && rec.linkedCardId.trim()
      ? rec.linkedCardId.trim()
      : null
  const amountNum = Number(rec.autoAddAmount)
  const autoAddAmount =
    Number.isFinite(amountNum) && amountNum >= 0
      ? roundCents(amountNum)
      : DEFAULT_OCTOPUS_AUTO_ADD_AMOUNT
  return { linkedCardId, autoAddAmount }
}

export function normalizeRegularExpenses(rawList: unknown): RegularExpense[] {
  if (!Array.isArray(rawList)) return []
  const seen = new Set<string>()
  const out: RegularExpense[] = []
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue
    const rec = item as Record<string, unknown>
    const id = typeof rec.id === "string" ? rec.id.trim() : ""
    const description = typeof rec.description === "string" ? rec.description.trim() : ""
    const cat = rec.category === "Home" ? "Home" : rec.category === "Bills" ? "Bills" : null
    const dayRaw = Math.trunc(Number(rec.dayOfMonth))
    const amountRaw = roundCents(Math.abs(Number(rec.amount)))
    const source = typeof rec.source === "string" && rec.source.trim() ? rec.source.trim() : "FPS"
    if (!id || !description || !cat || seen.has(id)) continue
    if (!Number.isFinite(dayRaw) || dayRaw < 1 || dayRaw > 31) continue
    if (!Number.isFinite(amountRaw) || amountRaw <= 0) continue
    seen.add(id)
    out.push({
      id,
      description,
      category: cat,
      dayOfMonth: dayRaw,
      amount: amountRaw,
      source,
    })
  }
  return out
}

export function parseRegularExpensesMeta(meta: unknown): RegularExpense[] | null {
  if (!meta || typeof meta !== "object") return null
  if (!("regular_expenses" in meta)) return null
  const raw = (meta as Record<string, unknown>).regular_expenses
  if (!Array.isArray(raw)) return null
  return normalizeRegularExpenses(raw)
}

export function parseBudgetPlanMeta(meta: unknown): BudgetPlan | null {
  if (!meta || typeof meta !== "object") return null
  if (!("budget_plan" in meta)) return null
  const raw = (meta as Record<string, unknown>).budget_plan
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  return normalizeBudgetPlan(raw)
}

export async function fetchRemoteUserPreferences(): Promise<{
  dismissedPendingKeys: string[] | null
  hideAmounts: boolean | null
  octopusConfig: OctopusPoolConfig | null
  regularExpenses: RegularExpense[] | null
  budgetPlan: BudgetPlan | null
}> {
  const supabase = getSupabase()
  if (!supabase) {
    return {
      dismissedPendingKeys: null,
      hideAmounts: null,
      octopusConfig: null,
      regularExpenses: null,
      budgetPlan: null,
    }
  }
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) {
    return {
      dismissedPendingKeys: null,
      hideAmounts: null,
      octopusConfig: null,
      regularExpenses: null,
      budgetPlan: null,
    }
  }
  return {
    dismissedPendingKeys: parseDismissedPendingKeysMeta(data.user.user_metadata),
    hideAmounts: parseHideAmountsMeta(data.user.user_metadata),
    octopusConfig: parseOctopusConfigMeta(data.user.user_metadata),
    regularExpenses: parseRegularExpensesMeta(data.user.user_metadata),
    budgetPlan: parseBudgetPlanMeta(data.user.user_metadata),
  }
}

export async function fetchRemoteDismissedPendingKeys(): Promise<string[] | null> {
  const prefs = await fetchRemoteUserPreferences()
  return prefs.dismissedPendingKeys
}

export async function persistRemoteHideAmounts(hidden: boolean): Promise<boolean> {
  const supabase = getSupabase()
  if (!supabase) return false
  const { error } = await supabase.auth.updateUser({
    data: { hide_amounts: Boolean(hidden) },
  })
  return !error
}

export async function persistRemoteOctopusConfig(config: OctopusPoolConfig): Promise<boolean> {
  const supabase = getSupabase()
  if (!supabase) return false
  const { error } = await supabase.auth.updateUser({
    data: {
      octopus_pool_config: {
        linkedCardId: config.linkedCardId || null,
        autoAddAmount: roundCents(Math.max(0, Number(config.autoAddAmount) || 0)),
      },
    },
  })
  return !error
}

export async function persistRemoteRegularExpenses(expenses: readonly RegularExpense[]): Promise<boolean> {
  const supabase = getSupabase()
  if (!supabase) return false
  const { error } = await supabase.auth.updateUser({
    data: {
      regular_expenses: normalizeRegularExpenses(expenses),
    },
  })
  return !error
}

export async function persistRemoteBudgetPlan(plan: BudgetPlan): Promise<boolean> {
  const supabase = getSupabase()
  if (!supabase) return false
  const { error } = await supabase.auth.updateUser({
    data: {
      budget_plan: normalizeBudgetPlan(plan),
    },
  })
  return !error
}

export async function persistRemoteDismissedPendingKeys(keys: readonly string[]): Promise<boolean> {
  const supabase = getSupabase()
  if (!supabase) return false
  const cleaned = [
    ...new Set(
      keys
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    ),
  ]
  const { error } = await supabase.auth.updateUser({
    data: { dismissed_pending_keys: cleaned },
  })
  return !error
}

export async function fetchActionHistory(userId: string): Promise<ActionHistoryEntry[]> {
  const supabase = getSupabase()
  if (!supabase || !userId) return []
  const { data, error } = await supabase
    .from("user_action_history")
    .select("*")
    .eq("owner_id", userId)
    .order("seq", { ascending: false })
    .limit(MAX_ACTION_HISTORY)
  if (error || !Array.isArray(data)) return []
  return (data as ActionHistoryRow[])
    .map((row) => actionHistoryFromRow(row))
    .filter((entry): entry is ActionHistoryEntry => Boolean(entry))
    .reverse()
}

export async function insertActionHistory(userId: string, entry: ActionHistoryEntry): Promise<void> {
  const supabase = getSupabase()
  if (!supabase || !userId) return
  const { error } = await supabase
    .from("user_action_history")
    .insert([rowFromActionHistory(entry, userId)])
  if (error) throw saveError()
}

export async function updateActionHistoryStatus(
  userId: string,
  id: string,
  status: ActionHistoryStatus
): Promise<void> {
  const supabase = getSupabase()
  if (!supabase || !userId || !id) return
  const { error } = await supabase
    .from("user_action_history")
    .update({ status })
    .eq("owner_id", userId)
    .eq("id", id)
  if (error) throw saveError()
}

export async function deleteActionHistoryIds(userId: string, ids: readonly string[]): Promise<void> {
  const supabase = getSupabase()
  if (!supabase || !userId || !ids.length) return
  const { error } = await supabase
    .from("user_action_history")
    .delete()
    .eq("owner_id", userId)
    .in("id", [...ids])
  if (error) throw saveError()
}
