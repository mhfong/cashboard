import { parseCsv } from "@/os/ledger-import.ts"
import { cardFromRow, type CreditCardRow } from "@/os/supabase-map.ts"
import type { CreditCard } from "@/os/types.ts"

function recordsFromCsv(text: string): Record<string, string>[] {
  const table = parseCsv(text)
  const header = table[0] ?? []
  const index = new Map(header.map((name, i) => [name, i]))
  return table.slice(1).map((cells) => {
    const row: Record<string, string> = {}
    for (const [name, i] of index) row[name] = cells[i] ?? ""
    return row
  })
}

function nullableNumber(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  return Number.isFinite(n) ? n : null
}

function rowFromCsv(row: Record<string, string>): CreditCardRow {
  return {
    id: row.id ?? "",
    owner_id: row.owner_id ?? "",
    account_id: row.account_id ?? "",
    account_kind: row.account_kind || "credit",
    slug: row.slug ?? "",
    display_name: row.display_name ?? "",
    last4: (row.last4 ?? "").trim() || null,
    credit_limit: nullableNumber(row.credit_limit ?? ""),
    statement_balance: nullableNumber(row.statement_balance ?? ""),
    post_statement_spent: nullableNumber(row.post_statement_spent ?? ""),
    unpaid_balance: nullableNumber(row.unpaid_balance ?? ""),
    statement_date: row.statement_date || null,
    due_date: row.due_date || null,
    paid_this_cycle: String(row.paid_this_cycle ?? "").trim().toLowerCase() === "true",
    max_borrow_credit: nullableNumber(row.max_borrow_credit ?? ""),
    borrow_scheduled: nullableNumber(row.borrow_scheduled ?? ""),
    borrowed_this_cycle: nullableNumber(row.borrowed_this_cycle ?? ""),
    currency: row.currency || "HKD",
    is_active: String(row.is_active ?? "").trim().toLowerCase() !== "false",
  }
}

export function parseCreditCardsCsv(text: string): CreditCard[] {
  return recordsFromCsv(text)
    .map((row) => cardFromRow(rowFromCsv(row)))
    .filter((card): card is CreditCard => Boolean(card))
}
