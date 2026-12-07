import type { ActionHistoryEntry } from "@/os/action-history.ts"
import { addDaysIso, formatDateHkt, formatHkdDec, formatTimeHm, parseTimestampMs } from "@/os/format.ts"
import { nextTxId } from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import { compareTransactionsNewestFirst } from "@/os/tx-list.ts"
import type {
  CashAccount,
  CashPoolKey,
  CreditCard,
  LedgerAccount,
  OctopusPoolConfig,
  Transaction,
} from "@/os/types.ts"

export type CashPoolDeltas = Partial<Record<CashPoolKey, number>>

export const CASH_POOL_ORDER: readonly CashPoolKey[] = [
  "saving",
  "octopus",
  "payme",
  "cash",
]

export const DEFAULT_OCTOPUS_AUTO_ADD_AMOUNT = 500

export const CASH_POOL_META: Record<
  CashPoolKey,
  {
    label: string
    defaultId: string
    slug: string
    paymentMethod: "FPS" | "Octopus" | "PayMe" | "Cash"
  }
> = {
  saving: {
    label: "Saving Account",
    defaultId: "pool-saving",
    slug: "pool-saving",
    paymentMethod: "FPS",
  },
  octopus: {
    label: "Octopus",
    defaultId: "pool-octopus",
    slug: "pool-octopus",
    paymentMethod: "Octopus",
  },
  payme: {
    label: "PayMe",
    defaultId: "pool-payme",
    slug: "pool-payme",
    paymentMethod: "PayMe",
  },
  cash: {
    label: "Real Cash",
    defaultId: "pool-cash",
    slug: "pool-cash",
    paymentMethod: "Cash",
  },
}

export function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function poolKeyForPaymentMethod(method: string): CashPoolKey | null {
  const key = canonicalPaymentMethod(method).trim().toLowerCase()
  if (key === "fps") return "saving"
  if (key === "octopus") return "octopus"
  if (key === "payme") return "payme"
  if (key === "cash") return "cash"
  return null
}

export function poolKeyForAccount(account: {
  id?: string
  slug?: string
  displayName?: string
  name?: string
  poolKey?: CashPoolKey
}): CashPoolKey {
  if (account.poolKey && CASH_POOL_ORDER.includes(account.poolKey)) {
    return account.poolKey
  }
  const slug = String(account.slug ?? "").trim().toLowerCase()
  const id = String(account.id ?? "").trim().toLowerCase()
  const name = String(account.displayName ?? account.name ?? "").trim().toLowerCase()
  if (slug === "pool-octopus" || slug.startsWith("pool-octopus-") || id === "pool-octopus" || name.includes("octopus")) {
    return "octopus"
  }
  if (slug === "pool-payme" || slug.startsWith("pool-payme-") || id === "pool-payme" || name.includes("payme")) {
    return "payme"
  }
  if (slug === "pool-cash" || slug.startsWith("pool-cash-") || id === "pool-cash" || name === "real cash" || name.includes("real cash")) {
    return "cash"
  }
  return "saving"
}

export function isAllowedPoolTransfer(from: CashPoolKey, to: CashPoolKey): boolean {
  if (from === to) return false
  if (from === "saving" && (to === "cash" || to === "payme")) return true
  if ((from === "cash" || from === "payme") && to === "saving") return true
  return false
}

export function getCashPoolBalance(
  cashAccounts: readonly CashAccount[],
  key: CashPoolKey
): number {
  let total = 0
  for (const account of cashAccounts) {
    if (poolKeyForAccount(account) === key) {
      total += Number(account.balance) || 0
    }
  }
  return roundCents(total)
}

export function findCashPoolAccount(
  cashAccounts: readonly CashAccount[],
  key: CashPoolKey
): CashAccount | undefined {
  return cashAccounts.find((account) => poolKeyForAccount(account) === key)
}

export function ensureCashPools(
  cashAccounts: readonly CashAccount[],
  createId?: () => string
): CashAccount[] {
  const byPool = new Map<CashPoolKey, CashAccount[]>()
  for (const account of cashAccounts) {
    const key = poolKeyForAccount(account)
    const list = byPool.get(key) ?? []
    list.push({ ...account, poolKey: key })
    byPool.set(key, list)
  }
  const out: CashAccount[] = []
  for (const key of CASH_POOL_ORDER) {
    const existing = byPool.get(key)
    if (existing && existing.length > 0) {
      out.push(
        ...existing.map((item) =>
          createId && item.id === CASH_POOL_META[key].defaultId
            ? { ...item, id: createId() }
            : item
        )
      )
    } else {
      const meta = CASH_POOL_META[key]
      out.push({
        id: createId ? createId() : meta.defaultId,
        poolKey: key,
        name: meta.label,
        balance: 0,
      })
    }
  }
  return out
}

function poolSlugForId(baseSlug: string, id: string): string {
  const suffix = id.replace(/-/g, "").slice(0, 8) || "pool"
  return `${baseSlug}-${suffix}`
}

export function ensureCashPoolLedgerAccounts(
  accounts: readonly LedgerAccount[],
  createId: () => string
): { accounts: LedgerAccount[]; added: boolean } {
  const existingKeys = new Set<CashPoolKey>()
  for (const account of accounts) {
    const kind = account.kind.trim().toLowerCase()
    if (kind === "credit" || kind === "investment") continue
    existingKeys.add(poolKeyForAccount(account))
  }
  let added = false
  const next = [...accounts]
  for (const key of CASH_POOL_ORDER) {
    if (existingKeys.has(key)) continue
    const meta = CASH_POOL_META[key]
    const id = createId()
    next.push({
      id,
      kind: "cash",
      slug: poolSlugForId(meta.slug, id),
      institution: meta.label,
      productName: meta.label,
      displayName: meta.label,
      currency: "HKD",
      isActive: true,
      bookBalance: 0,
    })
    added = true
  }
  return { accounts: added ? next : (accounts as LedgerAccount[]), added }
}

export function normalizeCashDeltas(deltas?: CashPoolDeltas | null): CashPoolDeltas | undefined {
  if (!deltas) return undefined
  const out: CashPoolDeltas = {}
  let hasAny = false
  for (const key of CASH_POOL_ORDER) {
    const val = roundCents(Number(deltas[key]) || 0)
    if (val !== 0) {
      out[key] = val
      hasAny = true
    }
  }
  return hasAny ? out : undefined
}

export function negateCashDeltas(deltas?: CashPoolDeltas | null): CashPoolDeltas | undefined {
  if (!deltas) return undefined
  const out: CashPoolDeltas = {}
  let hasAny = false
  for (const key of CASH_POOL_ORDER) {
    const val = roundCents(-(Number(deltas[key]) || 0))
    if (val !== 0) {
      out[key] = val
      hasAny = true
    }
  }
  return hasAny ? out : undefined
}

export function applyCashPoolDeltas(
  cashAccounts: readonly CashAccount[],
  deltas?: CashPoolDeltas | null
): CashAccount[] {
  const clean = normalizeCashDeltas(deltas)
  if (!clean) return cashAccounts as CashAccount[]
  const ensured = ensureCashPools(cashAccounts)
  const applied = new Set<CashPoolKey>()
  let changed = false
  const next = ensured.map((account) => {
    const key = poolKeyForAccount(account)
    const delta = clean[key]
    if (!delta || applied.has(key)) return account
    applied.add(key)
    const balance = roundCents(account.balance + delta)
    if (balance === account.balance) return account
    changed = true
    return { ...account, poolKey: key, balance }
  })
  return changed ? next : ensured
}

export function applyLedgerCashPoolDeltas(
  accounts: readonly LedgerAccount[],
  deltas?: CashPoolDeltas | null
): LedgerAccount[] {
  const clean = normalizeCashDeltas(deltas)
  if (!clean) return accounts as LedgerAccount[]
  const applied = new Set<CashPoolKey>()
  let changed = false
  const next = accounts.map((account) => {
    const kind = account.kind.trim().toLowerCase()
    if (kind === "credit" || kind === "investment") return account
    const key = poolKeyForAccount(account)
    const delta = clean[key]
    if (!delta || applied.has(key)) return account
    applied.add(key)
    const bookBalance = roundCents((account.bookBalance ?? 0) + delta)
    if (bookBalance === account.bookBalance) return account
    changed = true
    return { ...account, bookBalance }
  })
  return changed ? next : (accounts as LedgerAccount[])
}

export function setCashPoolBalance(
  cashAccounts: readonly CashAccount[],
  pool: CashPoolKey,
  nextBalance: number
): CashAccount[] {
  const ensured = ensureCashPools(cashAccounts)
  const target = roundCents(nextBalance)
  let updated = false
  return ensured.map((account) => {
    const key = poolKeyForAccount(account)
    if (key !== pool) return account
    if (!updated) {
      updated = true
      return { ...account, poolKey: key, balance: target }
    }
    return { ...account, poolKey: key, balance: 0 }
  })
}

export function applyDummyCashPoolTransactionDelta(
  prev: readonly Transaction[],
  next: readonly Transaction[],
  cashAccounts: readonly CashAccount[]
): CashAccount[] {
  const prevById = new Map(prev.map((tx) => [tx.id, tx]))
  const nextById = new Map(next.map((tx) => [tx.id, tx]))
  const deltas: CashPoolDeltas = {}
  for (const id of new Set([...prevById.keys(), ...nextById.keys()])) {
    const before = prevById.get(id)
    const after = nextById.get(id)
    const beforePool = before ? poolKeyForPaymentMethod(before.source) : null
    const afterPool = after ? poolKeyForPaymentMethod(after.source) : null
    const beforeAmt = before ? Number(before.amount) || 0 : 0
    const afterAmt = after ? Number(after.amount) || 0 : 0
    if (beforePool === afterPool && beforeAmt === afterAmt) continue
    if (beforePool && beforeAmt !== 0) {
      deltas[beforePool] = roundCents((deltas[beforePool] ?? 0) - beforeAmt)
    }
    if (afterPool && afterAmt !== 0) {
      deltas[afterPool] = roundCents((deltas[afterPool] ?? 0) + afterAmt)
    }
  }
  return applyCashPoolDeltas(cashAccounts, deltas)
}

export type PlannedCashEffects =
  | {
      ok: true
      extraTxs: Transaction[]
      extraCashDeltas?: CashPoolDeltas
      notes: string[]
    }
  | {
      ok: false
      error: string
      availableCash: number
      requiredCash: number
    }

function addPoolDelta(target: CashPoolDeltas, pool: CashPoolKey, amount: number) {
  target[pool] = roundCents((target[pool] ?? 0) + amount)
}

function aavsTimestampFor(createdAt?: string): string {
  const baseMs = createdAt ? Date.parse(createdAt) : Number.NaN
  if (Number.isFinite(baseMs)) return new Date(baseMs - 1000).toISOString()
  return new Date().toISOString()
}

function buildOctopusAavsTx(
  id: string,
  triggerTx: Transaction,
  linkedCard: CreditCard,
  topUp: number,
  count: number
): Transaction {
  return {
    id,
    date: triggerTx.date,
    description: count > 1 ? `Octopus Auto Add Value (×${count})` : "Octopus Auto Add Value",
    category: "Others",
    status: "Pending",
    amount: -topUp,
    source: canonicalPaymentMethod(linkedCard.name),
    accountId: linkedCard.accountId ?? null,
    createdAt: aavsTimestampFor(triggerTx.createdAt),
    excludeFromChart: true,
  }
}

export function planNewTransactionsCashEffects(params: {
  incomingTxs: readonly Transaction[]
  existingTransactions: readonly Transaction[]
  cashAccounts: readonly CashAccount[]
  creditCards: readonly CreditCard[]
  octopusConfig: OctopusPoolConfig
}): PlannedCashEffects {
  const { incomingTxs, existingTransactions, cashAccounts, creditCards, octopusConfig } = params
  const balances: Record<CashPoolKey, number> = {
    saving: getCashPoolBalance(cashAccounts, "saving"),
    octopus: getCashPoolBalance(cashAccounts, "octopus"),
    payme: getCashPoolBalance(cashAccounts, "payme"),
    cash: getCashPoolBalance(cashAccounts, "cash"),
  }
  const extraTxs: Transaction[] = []
  const extraDeltas: CashPoolDeltas = {}
  const notes: string[] = []
  const linkedCard = octopusConfig.linkedCardId
    ? creditCards.find((card) => card.id === octopusConfig.linkedCardId) ?? null
    : null
  const autoAddStep = roundCents(Math.max(0, Number(octopusConfig.autoAddAmount) || 0))
  const idPool: Transaction[] = [...existingTransactions, ...incomingTxs]

  for (const tx of incomingTxs) {
    const pool = poolKeyForPaymentMethod(tx.source)
    if (!pool) continue
    const signed = roundCents(Number(tx.amount) || 0)
    if (signed === 0) continue

    if (signed > 0) {
      balances[pool] = roundCents(balances[pool] + signed)
      continue
    }

    const spend = Math.abs(signed)
    if (pool === "cash") {
      if (roundCents(spend - balances.cash) > 0) {
        return {
          ok: false,
          availableCash: balances.cash,
          requiredCash: spend,
          error: `Insufficient Real Cash (${formatHkdDec(balances.cash)} available, need ${formatHkdDec(spend)}). Withdraw from Saving Account first.`,
        }
      }
      balances.cash = roundCents(balances.cash - spend)
      continue
    }

    if (pool === "payme") {
      const avail = Math.max(0, balances.payme)
      if (roundCents(spend - avail) > 0) {
        const topUp = roundCents(spend - avail)
        balances.saving = roundCents(balances.saving - topUp)
        balances.payme = roundCents(balances.payme + topUp)
        addPoolDelta(extraDeltas, "saving", -topUp)
        addPoolDelta(extraDeltas, "payme", topUp)
        notes.push(`PayMe auto +${formatHkdDec(topUp)} from Saving Account`)
      }
      balances.payme = roundCents(balances.payme - spend)
      continue
    }

    if (pool === "octopus") {
      if (roundCents(spend - balances.octopus) > 0 && linkedCard && autoAddStep > 0) {
        const shortfall = roundCents(spend - balances.octopus)
        const count = Math.ceil(shortfall / autoAddStep)
        const topUp = roundCents(count * autoAddStep)
        balances.octopus = roundCents(balances.octopus + topUp)
        addPoolDelta(extraDeltas, "octopus", topUp)
        const aavsId = nextTxId(idPool)
        const aavsTx = buildOctopusAavsTx(aavsId, tx, linkedCard, topUp, count)
        idPool.push(aavsTx)
        extraTxs.push(aavsTx)
        notes.push(`Octopus auto +${formatHkdDec(topUp)} via ${linkedCard.name}`)
      }
      balances.octopus = roundCents(balances.octopus - spend)
      continue
    }

    balances.saving = roundCents(balances.saving - spend)
  }

  return {
    ok: true,
    extraTxs,
    extraCashDeltas: normalizeCashDeltas(extraDeltas),
    notes,
  }
}

export function planEditTransactionCashEffects(params: {
  before: Transaction
  after: Transaction
  existingTransactions: readonly Transaction[]
  cashAccounts: readonly CashAccount[]
  creditCards: readonly CreditCard[]
  octopusConfig: OctopusPoolConfig
}): PlannedCashEffects {
  const { before, after, existingTransactions, cashAccounts, creditCards, octopusConfig } = params
  const beforePool = poolKeyForPaymentMethod(before.source)
  const afterPool = poolKeyForPaymentMethod(after.source)
  const beforeAmt = roundCents(Number(before.amount) || 0)
  const afterAmt = roundCents(Number(after.amount) || 0)

  if (!afterPool || afterAmt >= 0 || (beforePool === afterPool && beforeAmt === afterAmt)) {
    return { ok: true, extraTxs: [], notes: [] }
  }

  const currentBalances: Record<CashPoolKey, number> = {
    saving: getCashPoolBalance(cashAccounts, "saving"),
    octopus: getCashPoolBalance(cashAccounts, "octopus"),
    payme: getCashPoolBalance(cashAccounts, "payme"),
    cash: getCashPoolBalance(cashAccounts, "cash"),
  }

  // Rewind the before transaction's pool effect to get the pre-edit pool balance.
  if (beforePool && beforeAmt !== 0) {
    currentBalances[beforePool] = roundCents(currentBalances[beforePool] - beforeAmt)
  }

  const spend = Math.abs(afterAmt)
  const extraTxs: Transaction[] = []
  const extraDeltas: CashPoolDeltas = {}
  const notes: string[] = []

  if (afterPool === "cash") {
    const netCashChange = roundCents(
      (afterPool === "cash" ? afterAmt : 0) - (beforePool === "cash" ? beforeAmt : 0)
    )
    if (netCashChange < 0 && roundCents(spend - currentBalances.cash) > 0) {
      return {
        ok: false,
        availableCash: currentBalances.cash,
        requiredCash: spend,
        error: `Insufficient Real Cash (${formatHkdDec(currentBalances.cash)} available, need ${formatHkdDec(spend)}). Withdraw from Saving Account first.`,
      }
    }
    return { ok: true, extraTxs: [], notes: [] }
  }

  if (afterPool === "payme") {
    const avail = Math.max(0, currentBalances.payme)
    if (roundCents(spend - avail) > 0) {
      const topUp = roundCents(spend - avail)
      addPoolDelta(extraDeltas, "saving", -topUp)
      addPoolDelta(extraDeltas, "payme", topUp)
      notes.push(`PayMe auto +${formatHkdDec(topUp)} from Saving Account`)
    }
    return { ok: true, extraTxs, extraCashDeltas: normalizeCashDeltas(extraDeltas), notes }
  }

  if (afterPool === "octopus") {
    const linkedCard = octopusConfig.linkedCardId
      ? creditCards.find((card) => card.id === octopusConfig.linkedCardId) ?? null
      : null
    const autoAddStep = roundCents(Math.max(0, Number(octopusConfig.autoAddAmount) || 0))
    if (roundCents(spend - currentBalances.octopus) > 0 && linkedCard && autoAddStep > 0) {
      const shortfall = roundCents(spend - currentBalances.octopus)
      const count = Math.ceil(shortfall / autoAddStep)
      const topUp = roundCents(count * autoAddStep)
      addPoolDelta(extraDeltas, "octopus", topUp)
      const aavsId = nextTxId([...existingTransactions])
      extraTxs.push(buildOctopusAavsTx(aavsId, after, linkedCard, topUp, count))
      notes.push(`Octopus auto +${formatHkdDec(topUp)} via ${linkedCard.name}`)
    }
    return { ok: true, extraTxs, extraCashDeltas: normalizeCashDeltas(extraDeltas), notes }
  }

  return { ok: true, extraTxs: [], notes: [] }
}

export type PoolLogEntry = {
  id: string
  date: string
  timeHm: string | null
  createdAt?: string
  description: string
  amount: number
  tag?: string
}

function logDeltaFromAction(
  pool: CashPoolKey,
  entry: ActionHistoryEntry
): { amount: number; description: string; tag: string } | null {
  const action = entry.action
  switch (action.type) {
    case "pool-transfer":
      if (action.from === pool) {
        return {
          amount: -roundCents(action.amount),
          description: `Transfer to ${CASH_POOL_META[action.to].label}`,
          tag: "Transfer",
        }
      }
      if (action.to === pool) {
        return {
          amount: roundCents(action.amount),
          description: `Transfer from ${CASH_POOL_META[action.from].label}`,
          tag: "Transfer",
        }
      }
      return null
    case "pool-balance":
      if (action.pool !== pool) return null
      {
        const diff = roundCents(action.nextBalance - action.prevBalance)
        if (diff === 0) return null
        return {
          amount: diff,
          description: "Manual Balance Adjustment",
          tag: "Adjusted",
        }
      }
    case "card-pay":
      if (pool !== "saving" || action.due <= 0) return null
      return {
        amount: -roundCents(action.due),
        description: `Card Statement Paid (${action.nextCard.name})`,
        tag: "Billing",
      }
    case "card-borrow":
      if (pool !== "saving" || action.maxBorrow <= 0) return null
      return {
        amount: roundCents(action.maxBorrow),
        description: `Borrow from ${action.nextCard.name}`,
        tag: "Billing",
      }
    case "tx-add":
    case "tx-update":
    case "pending-confirm": {
      const deltas = action.extraCashDeltas
      if (!deltas) return null
      // PayMe auto top-up moves funds from Saving Account to PayMe without a ledger tx.
      if (pool === "saving" && deltas.saving && deltas.payme && deltas.saving < 0) {
        return {
          amount: roundCents(deltas.saving),
          description: "PayMe Auto Top-up",
          tag: "Internal",
        }
      }
      if (pool === "payme" && deltas.payme && deltas.saving && deltas.payme > 0) {
        return {
          amount: roundCents(deltas.payme),
          description: "Auto Top-up from Saving Account",
          tag: "Internal",
        }
      }
      return null
    }
    default:
      return null
  }
}

export function buildPoolTransactionLog(
  pool: CashPoolKey,
  transactions: readonly Transaction[],
  actionHistory: readonly ActionHistoryEntry[] = [],
  todayISO?: string
): PoolLogEntry[] {
  const cutoffDate = todayISO && /^\d{4}-\d{2}-\d{2}$/.test(todayISO)
    ? addDaysIso(todayISO, -1)
    : null
  const entries: PoolLogEntry[] = []
  for (const tx of transactions) {
    if (cutoffDate && tx.date < cutoffDate) continue
    if (poolKeyForPaymentMethod(tx.source) === pool) {
      entries.push({
        id: `tx:${tx.id}`,
        date: tx.date,
        timeHm: formatTimeHm(tx.createdAt),
        createdAt: tx.createdAt,
        description: tx.description,
        amount: roundCents(tx.amount),
      })
      continue
    }
    if (
      pool === "octopus" &&
      tx.description.startsWith("Octopus Auto Add Value")
    ) {
      const topUp = roundCents(Math.abs(tx.amount))
      if (topUp > 0) {
        entries.push({
          id: `aavs:${tx.id}`,
          date: tx.date,
          timeHm: formatTimeHm(tx.createdAt),
          createdAt: tx.createdAt,
          description: `${tx.description} (${tx.source})`,
          amount: topUp,
          tag: "Auto Add",
        })
      }
    }
  }

  for (const historyEntry of actionHistory) {
    if (historyEntry.status !== "applied") continue
    const item = logDeltaFromAction(pool, historyEntry)
    if (!item || item.amount === 0) continue
    const date =
      formatDateHkt(historyEntry.createdAt) ??
      historyEntry.createdAt.slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
    if (cutoffDate && date < cutoffDate) continue
    entries.push({
      id: `act:${historyEntry.id}`,
      date,
      timeHm: formatTimeHm(historyEntry.createdAt),
      createdAt: historyEntry.createdAt,
      description: item.description,
      amount: item.amount,
      tag: item.tag,
    })
  }

  entries.sort((a, b) => {
    const cmp = compareTransactionsNewestFirst(a, b)
    if (cmp !== 0) return cmp
    return (parseTimestampMs(b.createdAt) ?? 0) - (parseTimestampMs(a.createdAt) ?? 0)
  })
  return entries
}
