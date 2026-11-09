export type QuickAddMode = "pay" | "transfer"

export type Transaction = {
  id: string
  description: string
  category: string
  date: string
  amount: number
}

export type QuickAddDraft = {
  mode: QuickAddMode
  amount: string
  category: string
}

export type ApplyQuickAddResult =
  { ok: true; transactions: Transaction[] } | { ok: false; error: string }

export const SAMPLE_TODAY = "8 Nov"

export function formatGrouped(amount: number, digits: number): string {
  const [whole, fraction = ""] = Math.abs(amount).toFixed(digits).split(".")
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return digits > 0 ? `${grouped}.${fraction}` : grouped
}

export function formatHkd(
  amount: number,
  options?: { signed?: boolean; digits?: number }
): string {
  const digits = options?.digits ?? (Number.isInteger(Math.abs(amount)) ? 0 : 2)
  const body = `HK$ ${formatGrouped(amount, digits)}`
  if (!options?.signed || amount === 0) {
    return body
  }
  return amount > 0 ? `+ ${body}` : `− ${body}`
}

export function parseAmount(input: string): number | null {
  const trimmed = input.trim().replaceAll(",", "")
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null
  }
  const value = Number(trimmed)
  if (!Number.isFinite(value) || value <= 0) {
    return null
  }
  return Math.round(value * 100) / 100
}

export function applyQuickAdd(
  current: readonly Transaction[],
  draft: QuickAddDraft,
  id: string
): ApplyQuickAddResult {
  const parsed = parseAmount(draft.amount)
  if (parsed == null) {
    return { ok: false, error: "Enter an amount above zero." }
  }

  const next: Transaction = {
    id,
    description: draft.mode === "pay" ? "Card payment" : "Transfer",
    category: draft.mode === "transfer" ? "Transfer" : draft.category,
    date: SAMPLE_TODAY,
    amount: -parsed,
  }

  return { ok: true, transactions: [next, ...current] }
}

export function filterTransactions(
  transactions: readonly Transaction[],
  query: string
): Transaction[] {
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return [...transactions]
  }
  return transactions.filter((transaction) => {
    return (
      transaction.description.toLowerCase().includes(needle) ||
      transaction.category.toLowerCase().includes(needle)
    )
  })
}
