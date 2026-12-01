const ENTERTAINMENT = "Entertainment"
const OTHER_CATEGORIES = new Set(["other", "others"])
const COMMITTED_DENY = new Set(["film photo", "cardshow"])
const EXACT_PATTERNS = new Set(["party", "show", "live", "film", "game"])
const CONTAINS_PATTERNS = [
  "beyblade",
  "concert",
  "kktix",
  "merch",
  "popmart",
  "soven",
  "movie",
  "mcl",
  "broadway",
  "popcorn",
  "gacha",
  "steam",
  "wargame",
  "bookyay",
  "clubhouse",
  "partyroom",
  "pokemon",
  "pokefest",
  "riot",
]
const MODEL_CODE = /(^|[^a-z0-9])[ucb]x\d+([^a-z0-9]|$)/

export type EntertainmentRemapOptions = {
  allowlist?: Iterable<string>
  denylist?: Iterable<string>
}

export function normalizeRemapText(value: string): string {
  return String(value ?? "").trim().toLowerCase()
}

function normalizedSet(values?: Iterable<string>): Set<string> {
  const out = new Set<string>()
  if (!values) return out
  for (const value of values) {
    const normalized = normalizeRemapText(value)
    if (normalized) out.add(normalized)
  }
  return out
}

function hasToken(description: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(description)
}

export function matchesEntertainmentPattern(description: string): boolean {
  const desc = normalizeRemapText(description)
  if (!desc) return false
  if (EXACT_PATTERNS.has(desc)) return true
  if (MODEL_CODE.test(desc)) return true
  return CONTAINS_PATTERNS.some((token) => hasToken(desc, token))
}

export function parseEntertainmentRemapFile(raw: unknown): EntertainmentRemapOptions {
  const allowlist: string[] = []
  const denylist: string[] = []
  if (!raw || typeof raw !== "object") return { allowlist, denylist }
  const block = (raw as Record<string, unknown>).Entertainment
  if (!block || typeof block !== "object") return { allowlist, denylist }
  const record = block as { descriptions?: unknown; excludeDescriptions?: unknown }
  if (Array.isArray(record.descriptions)) {
    for (const item of record.descriptions) {
      if (typeof item === "string") allowlist.push(item)
    }
  }
  if (Array.isArray(record.excludeDescriptions)) {
    for (const item of record.excludeDescriptions) {
      if (typeof item === "string") denylist.push(item)
    }
  }
  return { allowlist, denylist }
}

export function remapImportedCategory(
  category: string,
  type: string,
  description: string,
  options: EntertainmentRemapOptions = {}
): string {
  if (normalizeRemapText(type) !== "expense") return category
  if (!OTHER_CATEGORIES.has(normalizeRemapText(category))) return category
  const desc = normalizeRemapText(description)
  if (!desc) return category
  const deny = normalizedSet(options.denylist)
  if (COMMITTED_DENY.has(desc) || deny.has(desc)) return category
  const allow = normalizedSet(options.allowlist)
  if (allow.has(desc) || matchesEntertainmentPattern(desc)) return ENTERTAINMENT
  return category
}
