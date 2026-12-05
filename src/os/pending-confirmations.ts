import { addDaysIso, addMonthsIso } from "@/os/format.ts"
import { canonicalCategory, monthlyIncomeDateForMonth } from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import type { Transaction } from "@/os/types.ts"

export type PendingSourceKind =
  | "income-day-salary"
  | "monthly-bill"
  | "income-day-home"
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
const MONTHLY_BILL_ALLOWLIST = ["clubsim", "icloud", "netflix", "youtube"] as const
const MONTHLY_BILL_SET = new Set<string>(MONTHLY_BILL_ALLOWLIST)
const HSBC_CBF_BILLS = new Set<string>(["icloud", "netflix"])
const HSBC_CBF_RATE = 0.01
const PARENT_HOME_RE =
  /parent|parents|mom|mum|mother|dad|father|family|家用|阿媽|阿爸|屋企/i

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

type DescGroup = {
  norm: string
  months: Set<string>
  latestTx: Transaction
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
  dismissedKeys?: Iterable<string>
  externalItems?: readonly PendingConfirmation[]
}): {
  items: PendingConfirmation[]
  monthIncomeDate: string
  firstOfMonthDate: string
} {
  const { transactions, todayISO, incomeDay = 28 } = input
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
  const homeDayDate = addDaysIso(monthIncomeDate, 1)
  const items: PendingConfirmation[] = []

  // Collect all distinct prior months present in the ledger
  const priorMonthSet = new Set<string>()
  for (const tx of transactions) {
    const m = String(tx.date ?? "").slice(0, 7)
    if (/^\d{4}-\d{2}$/.test(m) && m < currentMonth) priorMonthSet.add(m)
  }
  const allPriorMonths = [...priorMonthSet].sort()
  const recent2Months = new Set(allPriorMonths.slice(-2))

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

  // Rule 3: Home expense (pay to parent) on the day after Income Day
  if (todayISO >= homeDayDate) {
    const priorHomes = transactions.filter(
      (tx) =>
        tx.date.slice(0, 7) < currentMonth &&
        canonicalCategory(tx.category) === "Home" &&
        (Number(tx.amount) || 0) < 0
    )
    if (priorHomes.length > 0) {
      const homeGroups = new Map<string, DescGroup>()
      for (const tx of priorHomes) {
        const norm = normalizeTxDescription(tx.description)
        if (!norm) continue
        const m = tx.date.slice(0, 7)
        const existing = homeGroups.get(norm)
        if (existing) {
          existing.months.add(m)
          if (isNewerTx(tx, existing.latestTx)) existing.latestTx = tx
        } else {
          homeGroups.set(norm, { norm, months: new Set([m]), latestTx: tx })
        }
      }

      const groups = [...homeGroups.values()]
      const parentMatches = groups
        .filter((g) => PARENT_HOME_RE.test(g.latestTx.description))
        .sort(
          (a, b) =>
            b.months.size - a.months.size ||
            b.latestTx.date.localeCompare(a.latestTx.date) ||
            Math.abs(b.latestTx.amount) - Math.abs(a.latestTx.amount)
        )
      const recurringMatches = groups
        .filter((g) => g.months.size >= 2 && [...g.months].some((m) => recent2Months.has(m)))
        .sort(
          (a, b) =>
            b.months.size - a.months.size ||
            Math.abs(b.latestTx.amount) - Math.abs(a.latestTx.amount) ||
            b.latestTx.date.localeCompare(a.latestTx.date)
        )

      let homeTemplate: Transaction | null =
        parentMatches[0]?.latestTx ?? recurringMatches[0]?.latestTx ?? null
      if (!homeTemplate) {
        let latestHomeMonth = ""
        for (const tx of priorHomes) {
          const m = tx.date.slice(0, 7)
          if (m > latestHomeMonth) latestHomeMonth = m
        }
        const latestMonthHomes = priorHomes
          .filter((tx) => tx.date.slice(0, 7) === latestHomeMonth)
          .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount) || (isNewerTx(a, b) ? -1 : 1))
        homeTemplate = latestMonthHomes[0] ?? null
      }

      if (homeTemplate) {
        const norm = normalizeTxDescription(homeTemplate.description)
        const key = `income-day-home:${currentMonth}:${norm || homeTemplate.id}`
        const curHomes = transactions.filter(
          (tx) =>
            tx.date.slice(0, 7) === currentMonth &&
            canonicalCategory(tx.category) === "Home" &&
            (Number(tx.amount) || 0) < 0
        )
        const alreadyRecorded = curHomes.some(
          (cur) =>
            normalizeTxDescription(cur.description) === norm ||
            (Math.abs(cur.amount) === Math.abs(homeTemplate.amount) && cur.date >= monthIncomeDate)
        )
        if (!dismissed.has(key) && !alreadyRecorded) {
          items.push({
            key,
            sourceKind: "income-day-home",
            ruleBadge: "Income Day · Home",
            date: homeDayDate,
            description: homeTemplate.description,
            category: "Home",
            amount: -Math.abs(homeTemplate.amount),
            source: canonicalPaymentMethod(homeTemplate.source),
          })
        }
      }
    }
  }

  // 2: Recurring monthly Bills on the 1st day of each month (allowlisted recurring subscriptions/bills)
  if (todayISO >= firstOfMonthDate && allPriorMonths.length > 0) {
    const latestAllowlistedByNorm = new Map<string, Transaction>()
    for (const tx of transactions) {
      if (tx.date.slice(0, 7) >= currentMonth || (Number(tx.amount) || 0) >= 0) continue
      const norm = normalizeTxDescription(tx.description)
      if (!MONTHLY_BILL_SET.has(norm)) continue
      const existing = latestAllowlistedByNorm.get(norm)
      const txIsBill = canonicalCategory(tx.category) === "Bills"
      const existingIsBill = existing ? canonicalCategory(existing.category) === "Bills" : false
      if (
        !existing ||
        (txIsBill && !existingIsBill) ||
        (txIsBill === existingIsBill && isNewerTx(tx, existing))
      ) {
        latestAllowlistedByNorm.set(norm, tx)
      }
    }

    const curMonthExpenseNorms = new Set(
      transactions
        .filter((tx) => tx.date.slice(0, 7) === currentMonth && (Number(tx.amount) || 0) < 0)
        .map((tx) => normalizeTxDescription(tx.description))
    )

    for (const norm of MONTHLY_BILL_ALLOWLIST) {
      const template = latestAllowlistedByNorm.get(norm)
      if (!template) continue
      const source = canonicalPaymentMethod(template.source)
      const key = `monthly-bill:${currentMonth}:${norm}`
      if (!dismissed.has(key) && !curMonthExpenseNorms.has(norm)) {
        items.push({
          key,
          sourceKind: "monthly-bill",
          ruleBadge: "Monthly Bill · 1st",
          date: firstOfMonthDate,
          description: template.description,
          category: "Bills",
          amount: -Math.abs(template.amount),
          source,
        })
      }

      if (HSBC_CBF_BILLS.has(norm) && source.toLowerCase().includes("hsbc")) {
        const feeAmount = Math.round(Math.abs(template.amount) * HSBC_CBF_RATE * 100) / 100
        const feeDesc = `${template.description} CBF`
        const feeKey = `monthly-bill-cbf:${currentMonth}:${norm}`
        if (feeAmount > 0 && !dismissed.has(feeKey) && !curMonthExpenseNorms.has(normalizeTxDescription(feeDesc))) {
          items.push({
            key: feeKey,
            sourceKind: "monthly-bill",
            ruleBadge: "Monthly Bill · 1st",
            date: firstOfMonthDate,
            description: feeDesc,
            category: "Bills",
            amount: -feeAmount,
            source,
          })
        }
      }
    }
  }

  const external = (input.externalItems ?? []).filter((ext) => !dismissed.has(ext.key))

  return { items: [...external, ...items], monthIncomeDate, firstOfMonthDate }
}
