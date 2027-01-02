import { CASH_POOL_META, CASH_POOL_ORDER, poolKeyForAccount, poolKeyForPaymentMethod } from "@/os/cash-pools.ts"
import { parseLedgerDate } from "@/os/ledger-import.ts"
import {
  canonicalCategory,
  categoryFromLedger,
  clampDayOfMonth,
  dayOfMonthFromIso,
  resolveCardCycleDates,
} from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import { gmailKeyForId, shortcutKeyForId, type PendingConfirmation } from "@/os/pending-confirmations.ts"
import { hongKongTodayIso, newRecordId } from "@/os/supabase.ts"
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
  currency: string
  is_active: boolean
  book_balance: number | null
}

export type CreditAccountRow = {
  id: string
  owner_id: string
  kind: "credit"
  slug: string
  institution: string
  product_name: string
  display_name: string
  currency: string
  is_active: boolean
  book_balance: number | null
}

export type CreditCardRow = {
  id: string
  owner_id: string
  account_id: string
  /** Generated in Postgres. Reads may include it; writes omit it. */
  account_kind?: string
  display_name: string
  credit_limit: number | null
  statement_balance: number | null
  post_statement_spent: number | null
  statement_day: number | null
  due_day: number | null
  paid_this_cycle: boolean
  last_paid_date?: string | null
  last_paid_amount?: number | null
  max_borrow_credit: number | null
  borrowed_this_cycle: number | null
  currency: string
  is_active: boolean
  sort_order?: number | null
}

export type TransactionRow = {
  id: string
  owner_id: string
  account_id: string | null
  external_id: string | null
  payment_method: string
  account_kind: string | null
  type: "income" | "expense"
  status: string
  trans_date: string
  amount: number
  currency: string
  original_description: string
  cleaned_description: string
  category: string | null
  exclude_from_chart: boolean
  match_group_id: string | null
  created_at?: string | null
}

export type PendingTransactionRow = {
  id: string
  owner_id: string
  source_kind?: string | null
  status?: string | null
  type?: string | null
  trans_date: string
  amount: number
  description: string
  category?: string | null
  payment_method?: string | null
  raw_text?: string | null
  external_ref?: string | null
  check_status?: string | null
  created_at?: string | null
  resolved_at?: string | null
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
    currency: String(row.currency ?? CURRENCY).trim() || CURRENCY,
    isActive: row.is_active == null ? true : asBool(row.is_active),
    bookBalance: asNullableNumber(row.book_balance),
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
    currency: account.currency || CURRENCY,
    is_active: account.isActive,
    book_balance: account.bookBalance,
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
    currency: account.currency || CURRENCY,
    is_active: account.isActive,
    book_balance: account.bookBalance,
  }
}

export function cashAccountsFrom(accounts: LedgerAccount[]): CashAccount[] {
  const rows = accounts
    .filter((account) => accountGroup(account.kind) === "cash")
    .map((account) => ({
      id: account.id,
      poolKey: poolKeyForAccount(account),
      name: account.displayName || account.productName || "Cash",
      balance: account.bookBalance ?? 0,
    }))
  rows.sort(
    (a, b) => CASH_POOL_ORDER.indexOf(a.poolKey) - CASH_POOL_ORDER.indexOf(b.poolKey)
  )
  return rows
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
    const poolKey = poolKeyForAccount(row)
    const meta = CASH_POOL_META[poolKey]
    const name = row.name || meta.label
    next.push({
      id: row.id,
      kind: "cash",
      slug: ledgerSlug(row.poolKey ? meta.slug : name, row.id),
      institution: name,
      productName: name,
      displayName: name,
      currency: CURRENCY,
      isActive: true,
      bookBalance: row.balance,
    })
  }
  return next
}

function creditAccountFor(card: CreditCard, name: string, id: string): LedgerAccount {
  return {
    id,
    kind: "credit",
    slug: ledgerSlug(name, id),
    institution: name,
    productName: name,
    displayName: name,
    currency: card.currency || CURRENCY,
    isActive: card.isActive !== false,
    bookBalance: null,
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

export function cardFromRow(row: CreditCardRow, todayISO: string = hongKongTodayIso()): CreditCard | null {
  const id = String(row.id ?? "").trim()
  const accountId = String(row.account_id ?? "").trim()
  if (!id || !accountId) return null
  const statementDay = clampDayOfMonth(row.statement_day, 1)
  const dueDay = clampDayOfMonth(row.due_day, 15)
  const paidThisCycle = asBool(row.paid_this_cycle)
  const { statementDate, dueDate } = resolveCardCycleDates(statementDay, dueDay, paidThisCycle, todayISO)
  const statementBalance = asNumber(row.statement_balance)
  const postStatementSpent = asNumber(row.post_statement_spent)
  const borrowedAmount = asNullableNumber(row.borrowed_this_cycle)
  const lastPaidDate = isoOrNull(row.last_paid_date) ?? undefined
  const lastPaidAmountRaw = asNullableNumber(row.last_paid_amount)
  const lastPaidAmount =
    lastPaidAmountRaw != null && lastPaidAmountRaw > 0 ? lastPaidAmountRaw : undefined
  const sortOrderRaw = asNullableNumber(row.sort_order)
  const sortOrder = sortOrderRaw != null ? Math.trunc(sortOrderRaw) : undefined
  return {
    id,
    accountId,
    name: String(row.display_name ?? ""),
    creditLimit: asNumber(row.credit_limit),
    statementBalance,
    postStatementSpent,
    unpaidBalance: statementBalance + postStatementSpent,
    statementDate,
    dueDate,
    statementDay,
    dueDay,
    maxBorrowCredit: asNumber(row.max_borrow_credit),
    paidThisCycle,
    ...(lastPaidDate ? { lastPaidDate } : {}),
    ...(lastPaidAmount != null ? { lastPaidAmount } : {}),
    ...(sortOrder != null ? { sortOrder } : {}),
    borrowedAmount,
    borrowScheduled: false,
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
    display_name: name,
    credit_limit: card.creditLimit,
    statement_balance: card.statementBalance,
    post_statement_spent: card.postStatementSpent,
    statement_day: clampDayOfMonth(card.statementDay ?? dayOfMonthFromIso(card.statementDate, 1), 1),
    due_day: clampDayOfMonth(card.dueDay ?? dayOfMonthFromIso(card.dueDate, 15), 15),
    paid_this_cycle: card.paidThisCycle,
    last_paid_date: isoOrNull(card.lastPaidDate),
    last_paid_amount:
      card.lastPaidAmount != null && Number.isFinite(card.lastPaidAmount) && card.lastPaidAmount > 0
        ? card.lastPaidAmount
        : null,
    max_borrow_credit: card.maxBorrowCredit,
    borrowed_this_cycle: cycleAmount(card.borrowedThisCycle, card.borrowedAmount, card.maxBorrowCredit),
    currency: card.currency || CURRENCY,
    is_active: card.isActive !== false,
    sort_order:
      typeof card.sortOrder === "number" && Number.isFinite(card.sortOrder)
        ? Math.trunc(card.sortOrder)
        : null,
  }
}

export function linkedAccount(tx: Transaction, accounts: LedgerAccount[]): LedgerAccount | undefined {
  if (tx.accountId) {
    const byId = accounts.find((account) => account.id === tx.accountId)
    if (byId) return byId
  }
  const label = canonicalPaymentMethod(tx.source).trim().toLowerCase()
  if (!label) return undefined
  const poolKey = poolKeyForPaymentMethod(label)
  if (poolKey) {
    const cashAccounts = accounts.filter((account) => accountGroup(account.kind) === "cash")
    const byPool =
      cashAccounts.find((account) => poolKeyForAccount(account) === poolKey && account.isActive) ??
      cashAccounts.find((account) => poolKeyForAccount(account) === poolKey)
    if (byPool) return byPool
    const fallbackSaving =
      cashAccounts.find((account) => account.isActive) ?? cashAccounts[0]
    if (fallbackSaving) return fallbackSaving
  }
  const exact = accounts.find((account) => account.displayName.trim().toLowerCase() === label)
  if (exact) return exact
  return undefined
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
    source: canonicalPaymentMethod(String(row.payment_method ?? "")),
    createdAt: textOrNull(row.created_at) ?? undefined,
    excludeFromChart: asBool(row.exclude_from_chart),
    accountId: textOrNull(row.account_id),
    accountKind: textOrNull(row.account_kind),
    externalId: textOrNull(row.external_id),
    currency: String(row.currency ?? CURRENCY).trim() || CURRENCY,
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
  const paymentMethod = canonicalPaymentMethod(tx.source).trim() || "Cash"
  const createdAt = textOrNull(tx.createdAt)
  const hasTimestamp = Boolean(createdAt && /\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(createdAt))
  return {
    id: tx.id,
    owner_id: ownerId,
    account_id: linked?.id ?? textOrNull(tx.accountId),
    external_id: textOrNull(tx.externalId),
    payment_method: paymentMethod,
    account_kind: linked?.kind ?? textOrNull(tx.accountKind),
    type,
    status,
    trans_date: tx.date,
    ...(hasTimestamp ? { created_at: createdAt! } : {}),
    amount: Math.abs(signed),
    currency: tx.currency || CURRENCY,
    original_description: tx.originalDescription ?? description,
    cleaned_description: description,
    category: canonicalCategory(tx.category) || null,
    exclude_from_chart: Boolean(tx.excludeFromChart),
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
    a.currency === b.currency &&
    a.isActive === b.isActive &&
    a.bookBalance === b.bookBalance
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
    (a.originalDescription ?? null) === (b.originalDescription ?? null)
  )
}

export function stripAddressAfterComma(text: string): string {
  const trimmed = String(text ?? "").trim()
  if (!trimmed) return ""
  const cleaned = trimmed.replace(/\s*(?:,\s+|，).*$/, "").trim()
  return cleaned || trimmed
}

export function pendingConfirmationFromRow(row: PendingTransactionRow): PendingConfirmation | null {
  const id = String(row.id ?? "").trim()
  const date =
    isoOrNull(row.trans_date) ??
    parseLedgerDate(String(row.trans_date ?? "")) ??
    dayFromTimestamp(String(row.trans_date ?? "")) ??
    ""
  const abs = Math.abs(asNumber(row.amount))
  const source = canonicalPaymentMethod(String(row.payment_method ?? ""))
  if (!id || !date || abs < 0 || (abs === 0 && source === "Octopus")) return null
  const isGmail = String(row.source_kind ?? "").trim().toLowerCase() === "gmail"
  const type = String(row.type ?? "").trim().toLowerCase() === "income" ? "income" : "expense"
  const rawDescription =
    stripAddressAfterComma(String(row.description ?? "")) ||
    (isGmail ? "Gmail Payment" : "Shortcut Payment")
  const isOctopusTransit =
    source === "Octopus" && (rawDescription === "鐵路" || rawDescription === "巴士")
  const description =
    source === "Octopus" && rawDescription === "鐵路"
      ? "MTR"
      : source === "Octopus" && rawDescription === "巴士"
        ? "Bus"
        : rawDescription
  const mappedCategory = categoryFromLedger(canonicalCategory(row.category ?? ""), type, description)
  const category =
    isOctopusTransit && mappedCategory === "Others"
      ? "Transport"
      : source === "PayMe" && mappedCategory === "Others"
        ? "Food"
        : mappedCategory
  const checkStatus =
    String(row.check_status ?? "").trim().toLowerCase() === "matched" ? "matched" : undefined
  return {
    key: isGmail ? gmailKeyForId(id) : shortcutKeyForId(id),
    remoteId: id,
    sourceKind: isGmail ? "gmail" : "shortcut",
    ruleBadge: isGmail ? "Gmail" : "iPhone Shortcut",
    ...(checkStatus ? { checkStatus } : {}),
    date,
    createdAt: textOrNull(row.created_at) ?? undefined,
    description,
    category,
    amount: type === "income" ? abs : -abs,
    source,
  }
}

export function sameCreditCard(a: CreditCard, b: CreditCard): boolean {
  return (
    (a.accountId ?? "") === (b.accountId ?? "") &&
    a.name === b.name &&
    a.creditLimit === b.creditLimit &&
    a.statementBalance === b.statementBalance &&
    a.postStatementSpent === b.postStatementSpent &&
    a.unpaidBalance === b.unpaidBalance &&
    (a.statementDay ?? dayOfMonthFromIso(a.statementDate, 1)) === (b.statementDay ?? dayOfMonthFromIso(b.statementDate, 1)) &&
    (a.dueDay ?? dayOfMonthFromIso(a.dueDate, 15)) === (b.dueDay ?? dayOfMonthFromIso(b.dueDate, 15)) &&
    a.maxBorrowCredit === b.maxBorrowCredit &&
    a.paidThisCycle === b.paidThisCycle &&
    (a.lastPaidDate ?? "") === (b.lastPaidDate ?? "") &&
    (a.lastPaidAmount ?? 0) === (b.lastPaidAmount ?? 0) &&
    a.borrowScheduled === b.borrowScheduled &&
    a.borrowedThisCycle === b.borrowedThisCycle &&
    (a.borrowedAmount ?? 0) === (b.borrowedAmount ?? 0) &&
    (a.sortOrder ?? null) === (b.sortOrder ?? null)
  )
}
