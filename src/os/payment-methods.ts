export function paymentMethodOptions(input: {
  cashAccounts: { name: string }[]
  creditCards: { name: string }[]
  transactions: { source: string }[]
  current?: string
}): string[] {
  const primary: string[] = []
  const extras: string[] = []
  const seen = new Set<string>()

  function add(list: string[], raw: string | undefined) {
    const name = String(raw ?? "").trim()
    if (!name) return
    const key = name.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    list.push(name)
  }

  for (const account of input.cashAccounts) add(primary, account.name)
  for (const card of input.creditCards) add(primary, card.name)
  for (const tx of input.transactions) add(extras, tx.source)
  add(extras, input.current)

  extras.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
  return [...primary, ...extras]
}
