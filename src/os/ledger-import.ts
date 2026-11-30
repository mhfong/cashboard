import { EXPENSE_CATEGORIES } from "@/os/dummy.ts"
import type { ExpenseCategory, MonthlyPoint, MonthHistory, Transaction } from "@/os/types.ts"

const MONTH_INDEX: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const LONG_HK_DATE = /^(\d{1,2}) ([A-Za-z]+) (\d{4}) at (\d{1,2}):(\d{2}):(\d{2}) UTC\+8$/

export function parseLedgerDate(raw: string): string | null {
  const value = String(raw ?? "").trim()
  const iso = ISO_DATE.exec(value)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const long = LONG_HK_DATE.exec(value)
  if (!long) return null
  const month = MONTH_INDEX[long[2].toLowerCase()]
  const day = Number.parseInt(long[1] ?? "", 10)
  const year = Number.parseInt(long[3] ?? "", 10)
  if (!month || !year || !Number.isFinite(day) || day < 1 || day > 31) return null
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let field = ""
  let row: string[] = []
  let quoted = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i += 1
        continue
      }
      if (ch === '"') {
        quoted = false
        continue
      }
      field += ch
      continue
    }
    if (ch === '"') {
      quoted = true
      continue
    }
    if (ch === ",") {
      row.push(field)
      field = ""
      continue
    }
    if (ch === "\n") {
      row.push(field)
      if (row.some((cell) => cell.length)) rows.push(row)
      field = ""
      row = []
      continue
    }
    if (ch === "\r") continue
    field += ch
  }
  if (field.length || row.length) {
    row.push(field)
    if (row.some((cell) => cell.length)) rows.push(row)
  }
  return rows
}

function chartCategoryKey(name: string) {
  return name === "Other" ? "Others" : name
}

function monthLabel(yearMonth: string) {
  const [year, month] = yearMonth.split("-")
  const monthIdx = Number.parseInt(month ?? "1", 10) - 1
  const yearNum = Number.parseInt(year ?? "2026", 10)
  const short = MONTH_SHORT[monthIdx] ?? "Jan"
  return {
    series: `${short}${String(yearNum).slice(-2)}`,
    history: `${short} ${yearNum}`,
  }
}

export function transactionsFromLedgerRows(rows: Record<string, string>[]): Transaction[] {
  const out: Transaction[] = []
  for (const row of rows) {
    const id = (row["Document ID"] ?? "").trim()
    const date = parseLedgerDate(row.date ?? "")
    if (!id || !date) continue
    const abs = Math.abs(Number(row.amount) || 0)
    const isIncome = String(row.type ?? "").trim().toLowerCase() === "income"
    const excluded = String(row.excludeFromChart ?? "").trim().toLowerCase() === "true"
    const createdAt = parseLedgerDate(row.createdAt ?? "") ?? undefined
    out.push({
      id,
      date,
      description: row.description ?? "",
      category: row.category ?? "",
      status: isIncome ? "Settled" : "Paid",
      amount: isIncome ? abs : -abs,
      source: row.paymentMethod ?? "",
      createdAt,
      excludeFromChart: excluded,
    })
  }
  return out
}

export function chartsFromTransactions(
  transactions: Transaction[],
  baseCategories: ExpenseCategory[] = EXPENSE_CATEGORIES
): { monthlySeries: MonthlyPoint[]; catHistory: MonthHistory[]; categories: ExpenseCategory[] } {
  const byMonth = new Map<string, { income: number; expense: number; spentById: Record<string, number> }>()
  const idByKey = new Map(baseCategories.map((cat) => [cat.categoryKey, cat.id]))
  for (const tx of transactions) {
    if (tx.excludeFromChart) continue
    const yearMonth = tx.date.slice(0, 7)
    const rec = byMonth.get(yearMonth) ?? { income: 0, expense: 0, spentById: {} }
    if (tx.amount > 0) rec.income += tx.amount
    else if (tx.amount < 0) {
      rec.expense += Math.abs(tx.amount)
      const key = chartCategoryKey(tx.category)
      const catId = idByKey.get(key) ?? "cat-other"
      rec.spentById[catId] = (rec.spentById[catId] ?? 0) + Math.abs(tx.amount)
    }
    byMonth.set(yearMonth, rec)
  }
  const keys = [...byMonth.keys()].sort()
  const monthlySeries: MonthlyPoint[] = keys.map((key) => {
    const rec = byMonth.get(key)
    return { label: monthLabel(key).series, income: rec?.income ?? 0, expense: rec?.expense ?? 0 }
  })
  const catHistory: MonthHistory[] = keys.map((key) => ({
    key,
    label: monthLabel(key).history,
    spentById: { ...(byMonth.get(key)?.spentById ?? {}) },
  }))
  const monthCount = Math.max(1, catHistory.length)
  const latest = catHistory[catHistory.length - 1]
  const categories = baseCategories.map((cat) => {
    const total = catHistory.reduce((sum, month) => sum + (month.spentById[cat.id] ?? 0), 0)
    const spent = latest?.spentById[cat.id] ?? 0
    return { ...cat, spent, baseSpent: spent, monthlyAvg: total / monthCount }
  })
  return { monthlySeries, catHistory, categories }
}

export function parseLedgerCsv(text: string) {
  const table = parseCsv(text)
  const header = table[0] ?? []
  const index = new Map(header.map((name, i) => [name, i]))
  const rows = table.slice(1).map((cells) => {
    const row: Record<string, string> = {}
    for (const [name, i] of index) row[name] = cells[i] ?? ""
    return row
  })
  const transactions = transactionsFromLedgerRows(rows)
  const charts = chartsFromTransactions(transactions)
  return { transactions, ...charts }
}
