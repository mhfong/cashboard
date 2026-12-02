export const PAYMENT_METHODS = [
  "HSBC Red",
  "SC Mastercard",
  "PayMe",
  "FPS",
  "Octopus",
  "IBKR",
  "MOX",
  "DBS Eminent",
  "Cash",
  "Others",
] as const

const ALIASES: Record<string, string> = {
  other: "Others",
  others: "Others",
  "cash & others": "Others",
  payme: "PayMe",
  mox: "MOX",
  "mox credit": "MOX",
  "mox savings vault": "MOX",
  ibkr: "IBKR",
  "ibkr hkd": "IBKR",
  sc: "SC Mastercard",
  "sc cathay mastercard": "SC Mastercard",
  "hsbc checking": "Others",
}

export function canonicalPaymentMethod(name: string): string {
  const trimmed = String(name ?? "").trim()
  if (!trimmed) return trimmed
  const mapped = ALIASES[trimmed.toLowerCase()]
  if (mapped) return mapped
  const exact = PAYMENT_METHODS.find((method) => method.toLowerCase() === trimmed.toLowerCase())
  return exact ?? trimmed
}

export function paymentMethodOptions(current?: string): string[] {
  const list: string[] = [...PAYMENT_METHODS]
  const cur = canonicalPaymentMethod(current ?? "")
  if (cur && !list.some((method) => method.toLowerCase() === cur.toLowerCase())) {
    list.push(cur)
  }
  return list
}
