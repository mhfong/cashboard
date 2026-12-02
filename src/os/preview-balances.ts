import type { CashAccount, CreditCard, Transaction } from "@/os/types.ts"

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

export type PreviewBalancesResult = {
  cashAccounts: CashAccount[]
  creditCards: CreditCard[]
  previewTodayISO: string | null
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function overlayEntries(raw: unknown): Record<string, unknown>[] {
  return Array.isArray(raw) ? raw.filter((row): row is Record<string, unknown> => !!row && typeof row === "object") : []
}

export function sourceAliasesForCardName(name: string): string[] {
  const n = String(name || "").trim().toLowerCase()
  if (!n) return []
  const aliases = new Set([n])
  if (n.includes("hsbc") && n.includes("red")) aliases.add("hsbc red")
  if (n.includes("dbs")) aliases.add("dbs eminent")
  if (n.includes("mox")) {
    aliases.add("mox")
    aliases.add("mox credit")
  }
  if (n === "sc" || n.includes("cathay") || (n.includes("sc") && n.includes("mastercard"))) {
    aliases.add("sc")
    aliases.add("sc mastercard")
    aliases.add("sc cathay mastercard")
  }
  return [...aliases]
}

export function applyPreviewBalancesOverlay(
  cashAccounts: CashAccount[],
  creditCards: CreditCard[],
  raw: unknown
): PreviewBalancesResult {
  const root = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  const today = asNonEmptyString(root.previewTodayISO)
  const cashById = new Map(
    overlayEntries(root.cashAccounts)
      .filter((row) => row.overlay === true)
      .map((row) => [asNonEmptyString(row.id), row])
  )
  const cardById = new Map(
    overlayEntries(root.creditCards)
      .filter((row) => row.overlay === true)
      .map((row) => [asNonEmptyString(row.id), row])
  )

  const nextCash = cashAccounts.map((account) => {
    const hit = cashById.get(account.id)
    if (!hit) return account
    const name = asNonEmptyString(hit.name)
    const balance = asFiniteNumber(hit.balance)
    return {
      ...account,
      name: name ?? account.name,
      balance: balance ?? account.balance,
    }
  })

  const nextCards = creditCards.map((card) => {
    const hit = cardById.get(card.id)
    if (!hit) return card
    const name = asNonEmptyString(hit.name)
    const next: CreditCard = { ...card }
    if (name) next.name = name
    if ("last4" in hit) next.last4 = hit.last4 == null ? "" : String(hit.last4).trim()
    const creditLimit = asFiniteNumber(hit.creditLimit)
    const statementBalance = asFiniteNumber(hit.statementBalance)
    const postStatementSpent = asFiniteNumber(hit.postStatementSpent)
    const unpaidBalance = asFiniteNumber(hit.unpaidBalance)
    const statementDate = asNonEmptyString(hit.statementDate)
    const dueDate = asNonEmptyString(hit.dueDate)
    if (creditLimit != null) next.creditLimit = creditLimit
    if (statementBalance != null) next.statementBalance = statementBalance
    if (postStatementSpent != null) next.postStatementSpent = postStatementSpent
    if (unpaidBalance != null) next.unpaidBalance = unpaidBalance
    if (statementDate && ISO_DAY.test(statementDate)) next.statementDate = statementDate
    if (dueDate && ISO_DAY.test(dueDate)) next.dueDate = dueDate
    if (typeof hit.paidThisCycle === "boolean") next.paidThisCycle = hit.paidThisCycle
    return next
  })

  return {
    cashAccounts: nextCash,
    creditCards: nextCards,
    previewTodayISO: today && ISO_DAY.test(today) ? today : null,
  }
}

export function markPostStatementCardExpenses(
  transactions: Transaction[],
  cards: CreditCard[]
): Transaction[] {
  const rules = cards.map((card) => ({
    aliases: new Set(sourceAliasesForCardName(card.name)),
    cut: card.statementDate,
  }))
  return transactions.map((tx) => {
    if (tx.amount >= 0) return tx
    const source = String(tx.source || "").trim().toLowerCase()
    const rule = rules.find((item) => item.aliases.has(source))
    if (!rule?.cut) return tx
    return { ...tx, status: tx.date > rule.cut ? "Pending" : "Paid" }
  })
}
