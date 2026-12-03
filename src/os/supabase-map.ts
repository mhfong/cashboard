import { parseLedgerDate } from "@/os/ledger-import.ts"
import { canonicalCategory, categoryFromLedger } from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import { newRecordId } from "@/os/supabase.ts"
import type {
  CashAccount,
  CreditCard,
  InvestmentAccount,
  LedgerAccount,
  Transaction,
} from "@/os/types.ts"

const CURRENCY = "HKD"
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

export type AccountRow = {
  id: string
  owner_id: string
  kind: string
  slug: string
  institution: string
  product_name: string
  display_name: string
  last4: string | null
  currency: string
  is_active: boolean
  notes: string | null
  book_balance: number | null
  borrow_loan_balance: number | null
}

export type CreditAccountRow = {
  id: string
  owner_id: string
  kind: "credit"
  slug: string
  institution: string
  product_name: string
  display_name: string
  last4: string | null
  currency: string
  is_active: boolean
  notes: string | null
  book_balance: number | null
  borrow_loan_balance: number | null
}

export type CreditCardRow = {
  id: string
  owner_id: string
  account_id: string
  /** Generated in Postgres. Reads may include it; writes omit it. */
  account_kind?: string
  slug: string
  display_name: string
  last4: string | null
  credit_limit: number | null
  statement_balance: number | null
  post_statement_spent: number | null
  unpaid_balance: number | null
  statement_date: string | null
  due_date: string | null
  paid_this_cycle: boolean
  max_borrow_credit: number | null
  borrow_scheduled: number | null
  borrowed_this_cycle: number | null
  currency: string
  is_active: boolean
}

export type TransactionRow = {
  id: string
  owner_id: string
  account_id: string | null
  external_id: string | null
  source: string
  account_kind: string | null
  type: "income" | "expense"
  status: string
  trans_date: string
  posted_date: string | null
  amount: number
  currency: string
  original_description: string
  cleaned_description: string
  category: string | null
  exclude_from_chart: boolean
  statement_id: string | null
  match_group_id: string | null
  created_at?: string | null
}

function asNumber(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function asNullableNumber(value: unknown): number | null {
  if (value == null || value === "") return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function asBool(value: unknown): boolean {
  if (typeof value === "boolean") return value
  return String(value ?? "").trim().toLowerCase() === "true"
}

function textOrNull(value: unknown): string | null {
  if (value == null) return null
  const text = String(value).trim()
  return text ? text : null
}

function isoOrNull(value: unknown): string | null {
  const day = String(value ?? "").trim().slice(0, 10)
  return ISO_DAY.test(day) ? day : null
}

function dayFromTimestamp(raw: string): string | undefined {
  const value = String(raw ?? "").trim()
  const isoDay = /^(\d{4}-\d{2}-\d{2})/.exec(value)
  if (isoDay?.[1]) return isoDay[1]
  return parseLedgerDate(value) ?? undefined
}

export function accountGroup(kind: string): "cash" | "investment" | "credit" {
  const key = kind.trim().toLowerCase()
  if (key === "credit") return "credit"
  if (key === "investment") return "investment"
  return "cash"
}

export function ledgerSlug(label: string, id: string): string {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
  const suffix = id.replace(/-/g, "").slice(0, 8) || "account"
  return base ? `${base}-${suffix}` : suffix
}

export function accountFromRow(row: AccountRow): LedgerAccount | null {
  const id = String(row.id ?? "").trim()
  if (!id) return null
  return {
    id,
    kind: String(row.kind ?? "").trim() || "cash",
    slug: String(row.slug ?? ""),
    institution: String(row.institution ?? ""),
    productName: String(row.product_name ?? ""),
    displayName: String(row.display_name ?? ""),
    last4: textOrNull(row.last4),
    currency: String(row.currency ?? CURRENCY).trim() || CURRENCY,
    isActive: row.is_active == null ? true : asBool(row.is_active),
    notes: row.notes == null ? null : String(row.notes),
    bookBalance: asNullableNumber(row.book_balance),
    borrowLoanBalance: asNullableNumber(row.borrow_loan_balance),
  }
}

export function rowFromAccount(account: LedgerAccount, ownerId: string): AccountRow {
  return {
    id: account.id,
    owner_id: ownerId,
    kind: account.kind || "cash",
    slug: account.slug || ledgerSlug(account.displayName || account.kind, account.id),
    institution: account.institution || account.displayName || "Cash",
    product_name: account.productName || account.displayName || "Cash",
    display_name: account.displayName || account.productName || "Cash",
    last4: textOrNull(account.last4),
    currency: account.currency || CURRENCY,
    is_active: account.isActive,
    notes: account.notes,
    book_balance: account.bookBalance,
    borrow_loan_balance: account.borrowLoanBalance,
  }
}

export function rowFromCreditAccount(account: LedgerAccount, ownerId: string): CreditAccountRow {
  const name = account.displayName || account.productName || "Credit card"
  return {
    id: account.id,
    owner_id: ownerId,
    kind: "credit",
    slug: account.slug || ledgerSlug(name, account.id),
    institution: account.institution || name,
    product_name: account.productName || name,
    display_name: name,
    last4: textOrNull(account.last4),
    currency: account.currency || CURRENCY,
    is_active: account.isActive,
    notes: account.notes,
    book_balance: account.bookBalance,
    borrow_loan_balance: account.borrowLoanBalance,
  }
}

export function cashAccountsFrom(accounts: LedgerAccount[]): CashAccount[] {
  return accounts
    .filter((account) => accountGroup(account.kind) === "cash")
    .map((account) => ({
      id: account.id,
      name: account.displayName || account.productName || "Cash",
      balance: account.bookBalance ?? 0,
    }))
}

export function investmentAccountsFrom(accounts: LedgerAccount[]): InvestmentAccount[] {
  return accounts
    .filter((account) => accountGroup(account.kind) === "investment")
    .map((account) => ({
      id: account.id,
      name: account.displayName || account.productName || "Investment",
      balance: account.bookBalance ?? 0,
    }))
}

export function borrowLoanFrom(accounts: LedgerAccount[]): number {
  return accounts.reduce((sum, account) => sum + (account.borrowLoanBalance ?? 0), 0)
}

export function withCashBalances(accounts: LedgerAccount[], cash: CashAccount[]): LedgerAccount[] {
  const byId = new Map(cash.map((account) => [account.id, account]))
  const next = accounts.map((account) => {
    const hit = byId.get(account.id)
    if (!hit || accountGroup(account.kind) === "credit") return account
    return {
      ...account,
      displayName: hit.name || account.displayName,
      bookBalance: hit.balance,
    }
  })
  for (const row of cash) {
    if (next.some((account) => account.id === row.id)) continue
    const name = row.name || "Cash"
    next.push({
      id: row.id,
      kind: "cash",
      slug: ledgerSlug(name, row.id),
      institution: name,
      productName: name,
      displayName: name,
      last4: null,
      currency: CURRENCY,
      isActive: true,
      notes: null,
      bookBalance: row.balance,
      borrowLoanBalance: null,
    })
  }
  return next
}

export function withBorrowLoan(accounts: LedgerAccount[], total: number): LedgerAccount[] {
  if (!accounts.length) return accounts
  const target =
    accounts.find((account) => account.borrowLoanBalance != null && accountGroup(account.kind) !== "credit") ??
    accounts.find((account) => accountGroup(account.kind) === "cash") ??
    accounts[0]
  if (!target) return accounts
  return accounts.map((account) => {
    if (account.id === target.id) return { ...account, borrowLoanBalance: total }
    if (account.borrowLoanBalance == null) return account
    return { ...account, borrowLoanBalance: 0 }
  })
}

function creditAccountFor(card: CreditCard, name: string, id: string): LedgerAccount {
  return {
    id,
    kind: "credit",
    slug: ledgerSlug(name, id),
    institution: name,
    productName: name,
    displayName: name,
    last4: textOrNull(card.last4),
    currency: card.currency || CURRENCY,
    isActive: card.isActive !== false,
    notes: null,
    bookBalance: null,
    borrowLoanBalance: null,
  }
}

export function prepareCreditAccounts(
  cards: CreditCard[],
  accounts: LedgerAccount[]
): { cards: CreditCard[]; accounts: LedgerAccount[] } {
  const nextAccounts = accounts.map((account) => ({ ...account }))
  const nextCards = cards.map((card) => {
    const name = card.name.trim() || "Credit card"
    const linked = card.accountId
      ? nextAccounts.find((account) => account.id === card.accountId)
      : undefined
    let account: LedgerAccount
    if (linked && accountGroup(linked.kind) === "credit") {
      linked.kind = "credit"
      linked.displayName = name
      linked.productName = name
      linked.institution = linked.institution || name
      linked.slug = ledgerSlug(name, linked.id)
      linked.last4 = textOrNull(card.last4)
      linked.currency = card.currency || linked.currency || CURRENCY
      linked.isActive = card.isActive !== false
      account = linked
    } else if (card.accountId && !linked) {
      account = creditAccountFor(card, name, card.accountId)
      nextAccounts.push(account)
    } else {
      account = creditAccountFor(card, name, newRecordId())
      nextAccounts.push(account)
    }
    return { ...card, accountId: account.id, currency: card.currency || CURRENCY }
  })
  return { cards: nextCards, accounts: nextAccounts }
}

function cycleAmount(active: boolean, stored: number | null | undefined, fallback: number): number {
  if (!active) return 0
  if (stored != null && stored > 0) return stored
  if (fallback > 0) return fallback
  return 1
}

export function cardFromRow(row: CreditCardRow): CreditCard | null {
  const id = String(row.id ?? "").trim()
  const accountId = String(row.account_id ?? "").trim()
  if (!id || !accountId) return null
  const statementDate = isoOrNull(row.statement_date) ?? ""
  const dueDate = isoOrNull(row.due_date) ?? ""
  const borrowScheduledAmount = asNullableNumber(row.borrow_scheduled)
  const borrowedAmount = asNullableNumber(row.borrowed_this_cycle)
  return {
    id,
    accountId,
    name: String(row.display_name ?? ""),
    last4: String(row.last4 ?? ""),
    creditLimit: asNumber(row.credit_limit),
    statementBalance: asNumber(row.statement_balance),
    postStatementSpent: asNumber(row.post_statement_spent),
    unpaidBalance: asNumber(row.unpaid_balance),
    statementDate,
    dueDate,
    maxBorrowCredit: asNumber(row.max_borrow_credit),
    paidThisCycle: asBool(row.paid_this_cycle),
    borrowScheduledAmount,
    borrowedAmount,
    borrowScheduled: (borrowScheduledAmount ?? 0) > 0,
    borrowedThisCycle: (borrowedAmount ?? 0) > 0,
    currency: String(row.currency ?? CURRENCY).trim() || CURRENCY,
    isActive: row.is_active == null ? true : asBool(row.is_active),
  }
}

export function rowFromCard(card: CreditCard, ownerId: string): Omit<CreditCardRow, "account_kind"> {
  const accountId = String(card.accountId ?? "").trim()
  if (!accountId) throw new Error("Credit card is missing its credit account")
  const name = card.name.trim() || "Credit card"
  return {
    id: card.id,
    owner_id: ownerId,
    account_id: accountId,
    slug: ledgerSlug(name, card.id),
    display_name: name,
    last4: textOrNull(card.last4),
    credit_limit: card.creditLimit,
    statement_balance: card.statementBalance,
    post_statement_spent: card.postStatementSpent,
    unpaid_balance: card.unpaidBalance,
    statement_date: isoOrNull(card.statementDate),
    due_date: isoOrNull(card.dueDate),
    paid_this_cycle: card.paidThisCycle,
    max_borrow_credit: card.maxBorrowCredit,
    borrow_scheduled: cycleAmount(card.borrowScheduled, card.borrowScheduledAmount, 0),
    borrowed_this_cycle: cycleAmount(card.borrowedThisCycle, card.borrowedAmount, card.maxBorrowCredit),
    currency: card.currency || CURRENCY,
    is_active: card.isActive !== false,
  }
}

export function linkedAccount(tx: Transaction, accounts: LedgerAccount[]): LedgerAccount | undefined {
  if (tx.accountId) {
    const byId = accounts.find((account) => account.id === tx.accountId)
    if (byId) return byId
  }
  const label = canonicalPaymentMethod(tx.source).trim().toLowerCase()
  if (!label) return undefined
  return accounts.find((account) => account.displayName.trim().toLowerCase() === label)
}

export function transactionFromRow(row: TransactionRow): Transaction | null {
  const id = String(row.id ?? "").trim()
  const date =
    isoOrNull(row.trans_date) ??
    parseLedgerDate(String(row.trans_date ?? "")) ??
    dayFromTimestamp(String(row.trans_date ?? "")) ??
    ""
  if (!id || !date) return null
  const type = String(row.type ?? "").trim().toLowerCase() === "income" ? "income" : "expense"
  const abs = Math.abs(asNumber(row.amount))
  const original = String(row.original_description ?? "")
  const cleaned = String(row.cleaned_description ?? "").trim()
  const description = cleaned || original
  const status = String(row.status ?? "").trim()
  return {
    id,
    date,
    description,
    originalDescription: original,
    category: categoryFromLedger(canonicalCategory(row.category ?? ""), type, description),
    status: status || (type === "income" ? "Settled" : "Paid"),
    amount: type === "income" ? abs : -abs,
    source: canonicalPaymentMethod(String(row.source ?? "")),
    createdAt: dayFromTimestamp(String(row.created_at ?? "")),
    excludeFromChart: asBool(row.exclude_from_chart),
    accountId: textOrNull(row.account_id),
    accountKind: textOrNull(row.account_kind),
    externalId: textOrNull(row.external_id),
    postedDate: isoOrNull(row.posted_date),
    currency: String(row.currency ?? CURRENCY).trim() || CURRENCY,
    statementId: textOrNull(row.statement_id),
    matchGroupId: textOrNull(row.match_group_id),
  }
}

export function rowFromTransaction(
  tx: Transaction,
  ownerId: string,
  accounts: LedgerAccount[] = []
): TransactionRow {
  const signed = Number(tx.amount) || 0
  const type = signed > 0 ? "income" : "expense"
  const description = tx.description ?? ""
  const linked = linkedAccount(tx, accounts)
  const status = tx.status.trim() || (type === "income" ? "Settled" : "Paid")
  const source = canonicalPaymentMethod(tx.source).trim() || "manual"
  return {
    id: tx.id,
    owner_id: ownerId,
    account_id: linked?.id ?? textOrNull(tx.accountId),
    external_id: textOrNull(tx.externalId),
    source,
    account_kind: linked?.kind ?? textOrNull(tx.accountKind),
    type,
    status,
    trans_date: tx.date,
    posted_date: isoOrNull(tx.postedDate),
    amount: Math.abs(signed),
    currency: tx.currency || CURRENCY,
    original_description: tx.originalDescription ?? description,
    cleaned_description: description,
    category: canonicalCategory(tx.category) || null,
    exclude_from_chart: Boolean(tx.excludeFromChart),
    statement_id: textOrNull(tx.statementId),
    match_group_id: textOrNull(tx.matchGroupId),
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

export function sameAccount(a: LedgerAccount, b: LedgerAccount): boolean {
  return (
    a.kind === b.kind &&
    a.slug === b.slug &&
    a.institution === b.institution &&
    a.productName === b.productName &&
    a.displayName === b.displayName &&
    a.last4 === b.last4 &&
    a.currency === b.currency &&
    a.isActive === b.isActive &&
    a.notes === b.notes &&
    a.bookBalance === b.bookBalance &&
    a.borrowLoanBalance === b.borrowLoanBalance
  )
}

export function sameTransaction(a: Transaction, b: Transaction): boolean {
  return (
    a.date === b.date &&
    a.amount === b.amount &&
    a.category === b.category &&
    a.source === b.source &&
    a.description === b.description &&
    a.status === b.status &&
    Boolean(a.excludeFromChart) === Boolean(b.excludeFromChart) &&
    (a.accountId ?? null) === (b.accountId ?? null) &&
    (a.postedDate ?? null) === (b.postedDate ?? null) &&
    (a.originalDescription ?? null) === (b.originalDescription ?? null)
  )
}

export function sameCreditCard(a: CreditCard, b: CreditCard): boolean {
  return (
    (a.accountId ?? "") === (b.accountId ?? "") &&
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
    a.borrowedThisCycle === b.borrowedThisCycle &&
    (a.borrowScheduledAmount ?? 0) === (b.borrowScheduledAmount ?? 0) &&
    (a.borrowedAmount ?? 0) === (b.borrowedAmount ?? 0)
  )
}
