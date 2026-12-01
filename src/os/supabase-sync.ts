import { getSupabase } from "@/os/supabase.ts"
import {
  accountFromRow,
  cardFromRow,
  diffById,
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
  type TransactionRow,
} from "@/os/supabase-map.ts"
import type { CreditCard, LedgerAccount, Transaction } from "@/os/types.ts"

export type LedgerSnapshot = {
  accounts: LedgerAccount[]
  transactions: Transaction[]
  creditCards: CreditCard[]
}

function saveError(): Error {
  return new Error("Could not save to your ledger. Try again.")
}

function loadError(): Error {
  return new Error("Couldn't load ledger.")
}

export async function loadLedger(userId: string): Promise<LedgerSnapshot> {
  const supabase = getSupabase()
  if (!supabase) return { accounts: [], transactions: [], creditCards: [] }
  const [accountRes, cardRes, txRes] = await Promise.all([
    supabase.from("accounts").select("*").eq("owner_id", userId),
    supabase.from("credit_cards").select("*").eq("owner_id", userId),
    supabase.from("transactions").select("*").eq("owner_id", userId),
  ])
  if (accountRes.error || cardRes.error || txRes.error) throw loadError()
  const accounts = ((accountRes.data ?? []) as AccountRow[])
    .map((row) => accountFromRow(row))
    .filter((account): account is LedgerAccount => Boolean(account))
  const creditCards = ((cardRes.data ?? []) as CreditCardRow[])
    .map((row) => cardFromRow(row))
    .filter((card): card is CreditCard => Boolean(card))
  const transactions = ((txRes.data ?? []) as TransactionRow[])
    .map((row) => transactionFromRow(row))
    .filter((tx): tx is Transaction => Boolean(tx))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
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
  const upserts = [...inserted, ...updated].map((account) => rowFromAccount(account, userId))
  if (upserts.length) {
    const { error } = await supabase.from("accounts").upsert(upserts, { onConflict: "id" })
    if (error) throw saveError()
  }
  if (deleted.length) {
    const { error } = await supabase
      .from("accounts")
      .delete()
      .eq("owner_id", userId)
      .in(
        "id",
        deleted.map((account) => account.id)
      )
    if (error) throw saveError()
  }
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
  const upserts = [...inserted, ...updated].map((tx) => rowFromTransaction(tx, userId, accounts))
  if (upserts.length) {
    const { error } = await supabase.from("transactions").upsert(upserts, { onConflict: "id" })
    if (error) throw saveError()
  }
  if (deleted.length) {
    const { error } = await supabase
      .from("transactions")
      .delete()
      .eq("owner_id", userId)
      .in(
        "id",
        deleted.map((tx) => tx.id)
      )
    if (error) throw saveError()
  }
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
  const accountRows = prepared.accounts
    .filter((account) => touched.has(account.id))
    .map((account) => rowFromCreditAccount(account, userId))
  if (accountRows.length) {
    const { error } = await supabase.from("accounts").upsert(accountRows, { onConflict: "id" })
    if (error) throw saveError()
  }
  const cardRows = [...inserted, ...updated].map((card) => rowFromCard(card, userId))
  if (cardRows.length) {
    const { error } = await supabase.from("credit_cards").upsert(cardRows, { onConflict: "id" })
    if (error) throw saveError()
  }
  if (deleted.length) {
    const { error } = await supabase
      .from("credit_cards")
      .delete()
      .eq("owner_id", userId)
      .in(
        "id",
        deleted.map((card) => card.id)
      )
    if (error) throw saveError()
  }
  return prepared.accounts
}
