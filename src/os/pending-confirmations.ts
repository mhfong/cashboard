import { addMonthsIso } from "@/os/format.ts"
import { canonicalCategory, monthlyIncomeDateForMonth, regularExpenseDateForMonth } from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import type { RegularExpense, Transaction } from "@/os/types.ts"

export type PendingSourceKind =
  | "income-day-salary"
  | "regular-expense"
  | "shortcut"
  | "gmail"

export type PendingConfirmation = {
  key: string
  remoteId?: string
  sourceKind: PendingSourceKind
  ruleBadge: string
  checkStatus?: "unmatched" | "matched"
  date: string
  createdAt?: string
  description: string
  category: string
  amount: number
  source: string
}

export const SHORTCUT_KEY_PREFIX = "shortcut:"
export const GMAIL_KEY_PREFIX = "gmail:"

export function shortcutKeyForId(id: string): string {
  return `${SHORTCUT_KEY_PREFIX}${id}`
}

export function gmailKeyForId(id: string): string {
  return `${GMAIL_KEY_PREFIX}${id}`
}

export function shortcutRemoteIdFromKey(key: string): string | null {
  return key.startsWith(SHORTCUT_KEY_PREFIX) ? key.slice(SHORTCUT_KEY_PREFIX.length) || null : null
}

export function remotePendingIdFromKey(key: string): string | null {
  if (key.startsWith(SHORTCUT_KEY_PREFIX)) {
    return key.slice(SHORTCUT_KEY_PREFIX.length) || null
  }
  if (key.startsWith(GMAIL_KEY_PREFIX)) {
    return key.slice(GMAIL_KEY_PREFIX.length) || null
  }
  return null
}

const DISMISSED_STORAGE_PREFIX = "cashboard_dismissed_pending_v1"

function dayOrdinal(day: number): string {
  const mod100 = day % 100
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`
  const mod10 = day % 10
  if (mod10 === 1) return `${day}st`
  if (mod10 === 2) return `${day}nd`
  if (mod10 === 3) return `${day}rd`
  return `${day}th`
}

export function normalizeTxDescription(value: string): string {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ")
}

function storageKeyForScope(scope: string): string {
  return `${DISMISSED_STORAGE_PREFIX}:${scope || "local"}`
}

export function readDismissedPendingKeys(scope: string): string[] {
  try {
    const raw = localStorage.getItem(storageKeyForScope(scope))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === "string")
  } catch {
    return []
  }
}

export function writeDismissedPendingKeys(scope: string, keys: readonly string[]): void {
  try {
    localStorage.setItem(storageKeyForScope(scope), JSON.stringify([...new Set(keys)]))
  } catch {
    // ignore storage errors
  }
}

const KEY_MONTH_RE = /:(\d{4}-\d{2})(?::|$)/
const MAX_DISMISSED_KEYS = 100

/** Deduplicates dismissed pending keys and drops scheduled keys older than 12 months. */
export function pruneDismissedPendingKeys(
  keys: readonly string[],
  todayISO?: string
): string[] {
  const curYM = todayISO && /^\d{4}-\d{2}-\d{2}$/.test(todayISO) ? todayISO.slice(0, 7) : ""
  const cutoffYM = curYM ? addMonthsIso(`${curYM}-01`, -12).slice(0, 7) : ""
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of keys) {
    const key = typeof raw === "string" ? raw.trim() : ""
    if (!key || seen.has(key)) continue
    if (cutoffYM) {
      const m = KEY_MONTH_RE.exec(key)?.[1]
      if (m && m < cutoffYM) continue
    }
    seen.add(key)
    out.push(key)
  }
  return out.length > MAX_DISMISSED_KEYS ? out.slice(-MAX_DISMISSED_KEYS) : out
}

function isNewerTx(candidate: Transaction, existing: Transaction): boolean {
  return (
    candidate.date > existing.date ||
    (candidate.date === existing.date && candidate.id > existing.id)
  )
}

export function computePendingConfirmations(input: {
  transactions: readonly Transaction[]
  todayISO: string
  incomeDay?: number
  regularExpenses?: readonly RegularExpense[]
  dismissedKeys?: Iterable<string>
  externalItems?: readonly PendingConfirmation[]
}): {
  items: PendingConfirmation[]
  monthIncomeDate: string
  firstOfMonthDate: string
} {
  const { transactions, todayISO, incomeDay = 28, regularExpenses = [] } = input
  const dismissed = new Set(input.dismissedKeys ?? [])
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayISO)) {
    return { items: [...(input.externalItems ?? [])], monthIncomeDate: "", firstOfMonthDate: "" }
  }

  const [year, month] = todayISO.split("-").map((part) => Number.parseInt(part, 10))
  if (!year || !month) {
    return { items: [...(input.externalItems ?? [])], monthIncomeDate: "", firstOfMonthDate: "" }
  }

  const currentMonth = todayISO.slice(0, 7)
  const firstOfMonthDate = `${currentMonth}-01`
  const monthIncomeDate = monthlyIncomeDateForMonth(year, month - 1, incomeDay)
  const items: PendingConfirmation[] = []

  // 1 & 3: Income Day triggers (Salary + Home pay-to-parent)
  if (todayISO >= monthIncomeDate) {
    const priorSalaries = transactions.filter(
      (tx) =>
        tx.date.slice(0, 7) < currentMonth &&
        canonicalCategory(tx.category) === "Salary" &&
        (Number(tx.amount) || 0) > 0
    )
    let latestSalaryMonth = ""
    for (const tx of priorSalaries) {
      const m = tx.date.slice(0, 7)
      if (m > latestSalaryMonth) latestSalaryMonth = m
    }
    if (latestSalaryMonth) {
      const templates = priorSalaries
        .filter((tx) => tx.date.slice(0, 7) === latestSalaryMonth)
        .sort((a, b) => (isNewerTx(a, b) ? -1 : 1))
      const curSalaries = transactions.filter(
        (tx) =>
          tx.date.slice(0, 7) === currentMonth &&
          canonicalCategory(tx.category) === "Salary" &&
          (Number(tx.amount) || 0) > 0
      )
      const singleAlreadyRecorded = templates.length === 1 && curSalaries.length > 0
      if (!singleAlreadyRecorded) {
        for (const tpl of templates) {
          const norm = normalizeTxDescription(tpl.description)
          const key = `income-day-salary:${currentMonth}:${norm || tpl.id}`
          if (dismissed.has(key)) continue
          if (curSalaries.some((cur) => normalizeTxDescription(cur.description) === norm)) continue
          items.push({
            key,
            sourceKind: "income-day-salary",
            ruleBadge: "Income Day · Salary",
            date: monthIncomeDate,
            description: tpl.description,
            category: "Salary",
            amount: Math.abs(tpl.amount),
            source: canonicalPaymentMethod(tpl.source),
          })
        }
      }
    }
  }

  // 2: User-scheduled Regular Expenses (Home & Bills) from Timeline
  if (regularExpenses.length > 0) {
    const curMonthExpenses = transactions.filter(
      (tx) => tx.date.slice(0, 7) === currentMonth && (Number(tx.amount) || 0) < 0
    )
    for (const item of regularExpenses) {
      const scheduledDate = regularExpenseDateForMonth(year, month - 1, item.dayOfMonth)
      if (todayISO < scheduledDate) continue
      const key = `regular-expense:${currentMonth}:${item.id}`
      if (dismissed.has(key)) continue
      const norm = normalizeTxDescription(item.description)
      const alreadyRecorded = curMonthExpenses.some(
        (cur) =>
          normalizeTxDescription(cur.description) === norm &&
          canonicalCategory(cur.category) === item.category
      )
      if (alreadyRecorded) continue
      items.push({
        key,
        sourceKind: "regular-expense",
        ruleBadge: `${item.category} · ${dayOrdinal(item.dayOfMonth)}`,
        date: scheduledDate,
        description: item.description,
        category: item.category,
        amount: -Math.abs(item.amount),
        source: canonicalPaymentMethod(item.source),
      })
    }
  }

  const external = (input.externalItems ?? []).filter((ext) => !dismissed.has(ext.key))

  return { items: [...external, ...items], monthIncomeDate, firstOfMonthDate }
}
