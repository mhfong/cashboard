import { getSupabase } from "@/os/supabase.ts"
import {
  cardFromRow,
  diffById,
  rowFromCard,
  rowFromTransaction,
  sameCreditCard,
  sameTransaction,
  transactionFromRow,
  type CreditCardRow,
  type LedgerRow,
} from "@/os/supabase-map.ts"
import type { CreditCard, Transaction } from "@/os/types.ts"

export type LedgerSnapshot = {
  transactions: Transaction[]
  creditCards: CreditCard[]
}

function persistErrorMessage(): string {
  return "Could not save to your ledger. Try again."
}

export async function loadLedger(userId: string): Promise<LedgerSnapshot> {
  const supabase = getSupabase()
  if (!supabase) return { transactions: [], creditCards: [] }
  const [txRes, cardRes] = await Promise.all([
    supabase.from("transactions").select("*").eq("user_id", userId),
    supabase.from("credit_cards").select("*").eq("user_id", userId),
  ])
  if (txRes.error || cardRes.error) {
    throw new Error(persistErrorMessage())
  }
  const transactions = ((txRes.data ?? []) as LedgerRow[])
    .map((row) => transactionFromRow(row))
    .filter((tx): tx is Transaction => Boolean(tx))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
  const creditCards = ((cardRes.data ?? []) as CreditCardRow[])
    .map((row) => cardFromRow(row))
    .filter((card): card is CreditCard => Boolean(card))
  return { transactions, creditCards }
}

export async function persistTransactions(
  userId: string,
  prev: Transaction[],
  next: Transaction[]
): Promise<void> {
  const supabase = getSupabase()
  if (!supabase || prev === next) return
  const { inserted, updated, deleted } = diffById(prev, next, sameTransaction)
  const upserts = [...inserted, ...updated].map((tx) => rowFromTransaction(tx, userId))
  if (upserts.length) {
    const { error } = await supabase.from("transactions").upsert(upserts, { onConflict: "id" })
    if (error) throw new Error(persistErrorMessage())
  }
  if (deleted.length) {
    const { error } = await supabase
      .from("transactions")
      .delete()
      .eq("user_id", userId)
      .in("id", deleted.map((tx) => tx.id))
    if (error) throw new Error(persistErrorMessage())
  }
}

export async function persistCreditCards(
  userId: string,
  prev: CreditCard[],
  next: CreditCard[]
): Promise<void> {
  const supabase = getSupabase()
  if (!supabase || prev === next) return
  const { inserted, updated, deleted } = diffById(prev, next, sameCreditCard)
  const upserts = [...inserted, ...updated].map((card) => rowFromCard(card, userId))
  if (upserts.length) {
    const { error } = await supabase.from("credit_cards").upsert(upserts, { onConflict: "id" })
    if (error) throw new Error(persistErrorMessage())
  }
  if (deleted.length) {
    const { error } = await supabase
      .from("credit_cards")
      .delete()
      .eq("user_id", userId)
      .in("id", deleted.map((card) => card.id))
    if (error) throw new Error(persistErrorMessage())
  }
}
