import { EXPENSE_CATEGORIES } from "@/os/dummy.ts"
import { remapImportedCategory, type EntertainmentRemapOptions } from "@/os/category-remap.ts"
import { canonicalCategory, categoryFromLedger, isExcludedKpiCategory } from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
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

function pad2(value: number) {
  return String(value).padStart(2, "0")
}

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
  return `${year}-${pad2(month)}-${pad2(day)}`
}

export function parseLedgerDateTime(raw: string): string | null {
  const value = String(raw ?? "").trim()
  const iso = ISO_DATE.exec(value)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}T00:00:00`
  const long = LONG_HK_DATE.exec(value)
  if (!long) return null
  const month = MONTH_INDEX[long[2].toLowerCase()]
  const day = Number.parseInt(long[1] ?? "", 10)
  const year = Number.parseInt(long[3] ?? "", 10)
  const hour = Number.parseInt(long[4] ?? "", 10)
  const minute = Number.parseInt(long[5] ?? "", 10)
  const second = Number.parseInt(long[6] ?? "", 10)
  if (!month || !year || !Number.isFinite(day) || day < 1 || day > 31) return null
  if (![hour, minute, second].every((part) => Number.isFinite(part))) return null
  return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}`
}

function duplicateKey(tx: Transaction) {
  const flow = tx.amount > 0 ? "income" : "expense"
  return [tx.date, String(Math.abs(tx.amount)), tx.category, tx.description, tx.source, flow].join("\0")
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

export function transactionsFromLedgerRows(
  rows: Record<string, string>[],
  remap: EntertainmentRemapOptions = {}
): Transaction[] {
  const out: Transaction[] = []
  const seen = new Map<string, { index: number; createdAt: string | null }>()
  for (const row of rows) {
    const id = (row["Document ID"] ?? "").trim()
    const date = parseLedgerDate(row.date ?? "")
    if (!id || !date) continue
    const abs = Math.abs(Number(row.amount) || 0)
    const type = String(row.type ?? "").trim()
    const isIncome = type.toLowerCase() === "income"
    const excluded = String(row.excludeFromChart ?? "").trim().toLowerCase() === "true"
    const createdAt = parseLedgerDate(row.createdAt ?? "") ?? undefined
    const createdAtSort = parseLedgerDateTime(row.createdAt ?? "")
    const description = row.description ?? ""
    const tx: Transaction = {
      id,
      date,
      description,
      category: categoryFromLedger(
        remapImportedCategory(row.category ?? "", type, description, remap),
        type,
        description
      ),
      status: isIncome ? "Settled" : "Paid",
      amount: isIncome ? abs : -abs,
      source: canonicalPaymentMethod(row.paymentMethod ?? ""),
      createdAt,
      excludeFromChart: excluded,
    }
    const key = duplicateKey(tx)
    const existing = seen.get(key)
    if (!existing) {
      seen.set(key, { index: out.length, createdAt: createdAtSort })
      out.push(tx)
      continue
    }
    if (
      createdAtSort &&
      (!existing.createdAt || createdAtSort < existing.createdAt)
    ) {
      out[existing.index] = tx
      existing.createdAt = createdAtSort
    }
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
    const yearMonth = tx.date.slice(0, 7)
    const key = canonicalCategory(tx.category)
    if (tx.amount < 0 && key === "Loan") {
      const rec = byMonth.get(yearMonth) ?? { income: 0, expense: 0, spentById: {} }
      const loanId = idByKey.get("Loan") ?? "cat-loan"
      rec.spentById[loanId] = (rec.spentById[loanId] ?? 0) + Math.abs(tx.amount)
      byMonth.set(yearMonth, rec)
      continue
    }
    if (tx.excludeFromChart || isExcludedKpiCategory(tx.category)) continue
    const rec = byMonth.get(yearMonth) ?? { income: 0, expense: 0, spentById: {} }
    if (tx.amount > 0) rec.income += tx.amount
    else if (tx.amount < 0) {
      rec.expense += Math.abs(tx.amount)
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

export function parseLedgerCsv(text: string, remap: EntertainmentRemapOptions = {}) {
  const table = parseCsv(text)
  const header = table[0] ?? []
  const index = new Map(header.map((name, i) => [name, i]))
  const rows = table.slice(1).map((cells) => {
    const row: Record<string, string> = {}
    for (const [name, i] of index) row[name] = cells[i] ?? ""
    return row
  })
  const transactions = transactionsFromLedgerRows(rows, remap)
  const charts = chartsFromTransactions(transactions)
  return { transactions, ...charts }
}
