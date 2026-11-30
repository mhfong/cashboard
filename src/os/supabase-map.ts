import { parseLedgerDate } from "@/os/ledger-import.ts"
import { canonicalCategory, categoryFromLedger } from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import type { CreditCard, Transaction } from "@/os/types.ts"

export type LedgerRow = {
  id: string
  user_id: string
  amount: number
  category: string
  created_at: string | null
  date: string
  description: string
  exclude_from_chart: boolean
  payment_method: string
  type: "income" | "expense"
}

export type CreditCardRow = {
  id: string
  user_id: string
  name: string
  last4: string
  credit_limit: number
  statement_balance: number
  post_statement_spent: number
  unpaid_balance: number
  statement_date: string
  due_date: string
  max_borrow_credit: number
  paid_this_cycle: boolean
  borrow_scheduled: boolean
  borrowed_this_cycle: boolean
}

function asNumber(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function asBool(value: unknown): boolean {
  if (typeof value === "boolean") return value
  return String(value ?? "").trim().toLowerCase() === "true"
}

function dayFromTimestamp(raw: string): string | undefined {
  const value = String(raw ?? "").trim()
  const isoDay = /^(\d{4}-\d{2}-\d{2})/.exec(value)
  if (isoDay?.[1]) return isoDay[1]
  return parseLedgerDate(value) ?? undefined
}

export function transactionFromRow(row: LedgerRow): Transaction | null {
  const id = String(row.id ?? "").trim()
  const date = parseLedgerDate(String(row.date ?? "")) ?? dayFromTimestamp(String(row.date ?? "")) ?? ""
  if (!id || !date) return null
  const type = String(row.type ?? "").trim().toLowerCase() === "income" ? "income" : "expense"
  const abs = Math.abs(asNumber(row.amount))
  const description = String(row.description ?? "")
  return {
    id,
    date,
    description,
    category: categoryFromLedger(canonicalCategory(row.category ?? ""), type, description),
    status: type === "income" ? "Settled" : "Paid",
    amount: type === "income" ? abs : -abs,
    source: canonicalPaymentMethod(row.payment_method ?? ""),
    createdAt: dayFromTimestamp(String(row.created_at ?? "")),
    excludeFromChart: asBool(row.exclude_from_chart),
  }
}

export function rowFromTransaction(tx: Transaction, userId: string): LedgerRow {
  const isIncome = tx.amount > 0
  return {
    id: tx.id,
    user_id: userId,
    amount: Math.abs(Number(tx.amount) || 0),
    category: canonicalCategory(tx.category),
    created_at: tx.createdAt ? `${tx.createdAt}T00:00:00+08:00` : new Date().toISOString(),
    date: tx.date,
    description: tx.description,
    exclude_from_chart: Boolean(tx.excludeFromChart),
    payment_method: canonicalPaymentMethod(tx.source),
    type: isIncome ? "income" : "expense",
  }
}

export function cardFromRow(row: CreditCardRow): CreditCard | null {
  const id = String(row.id ?? "").trim()
  if (!id) return null
  const statementDate = parseLedgerDate(String(row.statement_date ?? "")) ?? String(row.statement_date ?? "")
  const dueDate = parseLedgerDate(String(row.due_date ?? "")) ?? String(row.due_date ?? "")
  return {
    id,
    name: String(row.name ?? ""),
    last4: String(row.last4 ?? ""),
    creditLimit: asNumber(row.credit_limit),
    statementBalance: asNumber(row.statement_balance),
    postStatementSpent: asNumber(row.post_statement_spent),
    unpaidBalance: asNumber(row.unpaid_balance),
    statementDate,
    dueDate,
    maxBorrowCredit: asNumber(row.max_borrow_credit),
    paidThisCycle: asBool(row.paid_this_cycle),
    borrowScheduled: asBool(row.borrow_scheduled),
    borrowedThisCycle: asBool(row.borrowed_this_cycle),
  }
}

export function rowFromCard(card: CreditCard, userId: string): CreditCardRow {
  return {
    id: card.id,
    user_id: userId,
    name: card.name,
    last4: card.last4,
    credit_limit: card.creditLimit,
    statement_balance: card.statementBalance,
    post_statement_spent: card.postStatementSpent,
    unpaid_balance: card.unpaidBalance,
    statement_date: card.statementDate,
    due_date: card.dueDate,
    max_borrow_credit: card.maxBorrowCredit,
    paid_this_cycle: card.paidThisCycle,
    borrow_scheduled: card.borrowScheduled,
    borrowed_this_cycle: card.borrowedThisCycle,
  }
}

export function diffById<T extends { id: string }>(
  prev: T[],
  next: T[],
  unchanged: (a: T, b: T) => boolean
): { inserted: T[]; updated: T[]; deleted: T[] } {
  const prevMap = new Map(prev.map((item) => [item.id, item]))
  const nextMap = new Map(next.map((item) => [item.id, item]))
  const inserted = next.filter((item) => !prevMap.has(item.id))
  const deleted = prev.filter((item) => !nextMap.has(item.id))
  const updated = next.filter((item) => {
    const prior = prevMap.get(item.id)
    return Boolean(prior && !unchanged(prior, item))
  })
  return { inserted, updated, deleted }
}

export function sameTransaction(a: Transaction, b: Transaction): boolean {
  return (
    a.date === b.date &&
    a.amount === b.amount &&
    a.category === b.category &&
    a.source === b.source &&
    a.description === b.description &&
    Boolean(a.excludeFromChart) === Boolean(b.excludeFromChart)
  )
}

export function sameCreditCard(a: CreditCard, b: CreditCard): boolean {
  return (
    a.name === b.name &&
    a.last4 === b.last4 &&
    a.creditLimit === b.creditLimit &&
    a.statementBalance === b.statementBalance &&
    a.postStatementSpent === b.postStatementSpent &&
    a.unpaidBalance === b.unpaidBalance &&
    a.statementDate === b.statementDate &&
    a.dueDate === b.dueDate &&
    a.maxBorrowCredit === b.maxBorrowCredit &&
    a.paidThisCycle === b.paidThisCycle &&
    a.borrowScheduled === b.borrowScheduled &&
    a.borrowedThisCycle === b.borrowedThisCycle
  )
}
