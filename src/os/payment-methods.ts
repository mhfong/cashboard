export const DEFAULT_PAYMENT_METHODS = [
  "FPS",
  "Cash",
  "Octopus",
  "PayMe",
] as const

export const PAYMENT_METHODS = DEFAULT_PAYMENT_METHODS

const ALIASES: Record<string, string> = {
  other: "Cash",
  others: "Cash",
  "cash & others": "Cash",
  manual: "Cash",
  payme: "PayMe",
  mox: "MOX",
  "mox credit": "MOX",
  "mox savings vault": "MOX",
  ibkr: "FPS",
  "ibkr hkd": "FPS",
  "sc cathay mastercard": "SC Mastercard",
  "hsbc checking": "FPS",
}

export function canonicalPaymentMethod(name: string): string {
  const trimmed = String(name ?? "").trim()
  if (!trimmed) return trimmed
  const mapped = ALIASES[trimmed.toLowerCase()]
  if (mapped) return mapped
  const exact = DEFAULT_PAYMENT_METHODS.find((method) => method.toLowerCase() === trimmed.toLowerCase())
  return exact ?? trimmed
}

export function paymentMethodOptions(
  current?: string,
  creditCards?: readonly { name: string }[]
): string[] {
  const list: string[] = [...DEFAULT_PAYMENT_METHODS]
  const pushUnique = (raw: string) => {
    const label = canonicalPaymentMethod(raw)
    if (!label) return
    if (!list.some((method) => method.toLowerCase() === label.toLowerCase())) {
      list.push(label)
    }
  }
  if (creditCards) {
    for (const card of creditCards) pushUnique(card.name)
  }
  if (current) pushUnique(current)
  return list
}

export function isCreditCardPaymentMethod(
  method: string,
  creditCards?: readonly { name: string }[]
): boolean {
  const canonical = canonicalPaymentMethod(method).trim().toLowerCase()
  if (!canonical) return false
  if (DEFAULT_PAYMENT_METHODS.some((base) => base.toLowerCase() === canonical)) return false
  if (creditCards) {
    return creditCards.some((card) => canonicalPaymentMethod(card.name).trim().toLowerCase() === canonical)
  }
  return false
}
