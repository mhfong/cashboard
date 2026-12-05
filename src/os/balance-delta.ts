import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import { accountGroup, linkedAccount } from "@/os/supabase-map.ts"
import type { CreditCard, LedgerAccount, Transaction } from "@/os/types.ts"

type SpendField = "statementBalance" | "postStatementSpent"

type TxEffect = {
  accountId: string | null
  cardId: string | null
  field: SpendField | null
  signed: number
}

function cents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

// Spending after the statement cut is post_statement_spent.
// Spending on or before the cut is statement_balance.
function spendField(card: CreditCard, date: string): SpendField {
  const cut = card.statementDate.trim()
  if (cut && date <= cut) return "statementBalance"
  return "postStatementSpent"
}

function effectOf(tx: Transaction, accounts: LedgerAccount[], cards: CreditCard[]): TxEffect {
  const signed = Number(tx.amount) || 0
  const account = linkedAccount(tx, accounts)
  if (account) {
    const card =
      accountGroup(account.kind) === "credit"
        ? cards.find((item) => item.accountId === account.id) ??
          cards.find((item) => item.name.trim().toLowerCase() === account.displayName.trim().toLowerCase())
        : undefined
    return {
      accountId: account.id,
      cardId: card?.id ?? null,
      field: card ? spendField(card, tx.date) : null,
      signed,
    }
  }
  const source = canonicalPaymentMethod(tx.source).trim().toLowerCase()
  const card = source ? cards.find((item) => item.name.trim().toLowerCase() === source) : undefined
  return {
    accountId: card?.accountId ?? null,
    cardId: card?.id ?? null,
    field: card ? spendField(card, tx.date) : null,
    signed,
  }
}

function sameEffect(a: TxEffect | null, b: TxEffect | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.accountId === b.accountId && a.cardId === b.cardId && a.field === b.field && a.signed === b.signed
}

function withBook(accounts: LedgerAccount[], id: string | null, delta: number): LedgerAccount[] {
  if (!id || delta === 0) return accounts
  let changed = false
  const next = accounts.map((account) => {
    if (account.id !== id) return account
    const bookBalance = cents((account.bookBalance ?? 0) + delta)
    if (bookBalance === account.bookBalance) return account
    changed = true
    return { ...account, bookBalance }
  })
  return changed ? next : accounts
}

function withCard(cards: CreditCard[], id: string | null, field: SpendField | null, owedDelta: number): CreditCard[] {
  if (!id || !field || owedDelta === 0) return cards
  let changed = false
  const next = cards.map((card) => {
    if (card.id !== id) return card
    const statementBalance = field === "statementBalance" ? cents(card.statementBalance + owedDelta) : card.statementBalance
    const postStatementSpent = field === "postStatementSpent" ? cents(card.postStatementSpent + owedDelta) : card.postStatementSpent
    const unpaidBalance = cents(card.unpaidBalance + owedDelta)
    if (
      statementBalance === card.statementBalance &&
      postStatementSpent === card.postStatementSpent &&
      unpaidBalance === card.unpaidBalance
    ) {
      return card
    }
    changed = true
    return { ...card, statementBalance, postStatementSpent, unpaidBalance }
  })
  return changed ? next : cards
}

function applyEffect(
  accounts: LedgerAccount[],
  cards: CreditCard[],
  effect: TxEffect,
  direction: 1 | -1
): { accounts: LedgerAccount[]; cards: CreditCard[] } {
  const signedDelta = direction * effect.signed
  return {
    accounts: withBook(accounts, effect.accountId, signedDelta),
    cards: withCard(cards, effect.cardId, effect.field, -signedDelta),
  }
}

export function applyTransactionBalanceDelta(
  prev: Transaction[],
  next: Transaction[],
  accounts: LedgerAccount[],
  cards: CreditCard[]
): { accounts: LedgerAccount[]; cards: CreditCard[] } {
  const prevById = new Map(prev.map((tx) => [tx.id, tx]))
  const nextById = new Map(next.map((tx) => [tx.id, tx]))
  let accountsOut = accounts
  let cardsOut = cards
  for (const id of new Set([...prevById.keys(), ...nextById.keys()])) {
    const before = prevById.get(id)
    const after = nextById.get(id)
    const from = before ? effectOf(before, accounts, cards) : null
    const to = after ? effectOf(after, accounts, cards) : null
    if (sameEffect(from, to)) continue
    if (from) {
      const removed = applyEffect(accountsOut, cardsOut, from, -1)
      accountsOut = removed.accounts
      cardsOut = removed.cards
    }
    if (to) {
      const added = applyEffect(accountsOut, cardsOut, to, 1)
      accountsOut = added.accounts
      cardsOut = added.cards
    }
  }
  return { accounts: accountsOut, cards: cardsOut }
}

export function applyCardDeltaForTxIds(
  prev: Transaction[],
  next: Transaction[],
  cards: CreditCard[],
  txIds?: readonly string[]
): CreditCard[] {
  if (!txIds?.length) return cards
  const filter = new Set(txIds)
  const prevFiltered = prev.filter((tx) => filter.has(tx.id))
  const nextFiltered = next.filter((tx) => filter.has(tx.id))
  return applyTransactionBalanceDelta(prevFiltered, nextFiltered, [], cards).cards
}
