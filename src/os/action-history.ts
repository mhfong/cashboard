import type { CashPoolDeltas } from "@/os/cash-pools.ts"
import type { CashPoolKey, CreditCard, Transaction } from "@/os/types.ts"

export const MAX_ACTION_HISTORY = 30

export type LedgerUndoAction =
  | {
      type: "tx-add"
      tx: Transaction
      pendingKey?: string
      extraTxs?: Transaction[]
      extraCashDeltas?: CashPoolDeltas
    }
  | {
      type: "tx-update"
      before: Transaction
      after: Transaction
      extraTxs?: Transaction[]
      extraCashDeltas?: CashPoolDeltas
    }
  | { type: "tx-delete"; tx: Transaction; index: number }
  | {
      type: "pending-confirm"
      txs: Transaction[]
      pendingKeys: string[]
      extraTxs?: Transaction[]
      extraCashDeltas?: CashPoolDeltas
    }
  | { type: "pending-dismiss"; pendingKeys: string[] }
  | {
      type: "card-pay"
      prevCard: CreditCard
      nextCard: CreditCard
      due: number
      settledTxIds: string[]
    }
  | {
      type: "card-borrow"
      prevCard: CreditCard
      nextCard: CreditCard
      maxBorrow: number
      tx: Transaction
    }
  | {
      type: "pool-transfer"
      from: CashPoolKey
      to: CashPoolKey
      amount: number
    }
  | {
      type: "pool-balance"
      pool: CashPoolKey
      prevBalance: number
      nextBalance: number
    }

export type ActionHistoryStatus = "applied" | "undone"

export type ActionHistoryEntry = {
  id: string
  label: string
  action: LedgerUndoAction
  status: ActionHistoryStatus
  createdAt: string
}

export type ActionHistoryRow = {
  id: string
  owner_id: string
  seq?: number
  label: string
  action_type: string
  payload: unknown
  status: string
  created_at?: string | null
}

const VALID_TYPES = new Set<LedgerUndoAction["type"]>([
  "tx-add",
  "tx-update",
  "tx-delete",
  "pending-confirm",
  "pending-dismiss",
  "card-pay",
  "card-borrow",
  "pool-transfer",
  "pool-balance",
])

export function actionHistoryFromRow(row: ActionHistoryRow): ActionHistoryEntry | null {
  const id = String(row.id ?? "").trim()
  const label = String(row.label ?? "").trim()
  const type = String(row.action_type ?? "").trim() as LedgerUndoAction["type"]
  if (!id || !label || !VALID_TYPES.has(type)) return null
  if (!row.payload || typeof row.payload !== "object") return null
  const payload = row.payload as Record<string, unknown>
  if (payload.type !== type) return null
  const status: ActionHistoryStatus =
    String(row.status ?? "").trim().toLowerCase() === "undone" ? "undone" : "applied"
  return {
    id,
    label,
    action: payload as unknown as LedgerUndoAction,
    status,
    createdAt: String(row.created_at ?? ""),
  }
}

export function rowFromActionHistory(
  entry: ActionHistoryEntry,
  ownerId: string
): Omit<ActionHistoryRow, "seq"> {
  return {
    id: entry.id,
    owner_id: ownerId,
    label: entry.label,
    action_type: entry.action.type,
    payload: entry.action,
    status: entry.status,
    created_at: entry.createdAt || new Date().toISOString(),
  }
}

export function nextUndoEntry(entries: readonly ActionHistoryEntry[]): ActionHistoryEntry | null {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i]
    if (entry?.status === "applied") return entry
  }
  return null
}

export function nextRedoEntry(entries: readonly ActionHistoryEntry[]): ActionHistoryEntry | null {
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]
    if (entry?.status === "undone") return entry
  }
  return null
}

export function pushActionHistory(
  entries: readonly ActionHistoryEntry[],
  nextEntry: ActionHistoryEntry,
  maxEntries = MAX_ACTION_HISTORY
): { next: ActionHistoryEntry[]; removedIds: string[] } {
  const removedIds: string[] = []
  const kept: ActionHistoryEntry[] = []
  for (const entry of entries) {
    if (entry.status === "undone") {
      removedIds.push(entry.id)
    } else {
      kept.push(entry)
    }
  }
  kept.push(nextEntry)
  if (kept.length > maxEntries) {
    const overflow = kept.length - maxEntries
    for (let i = 0; i < overflow; i += 1) {
      const dropped = kept[i]
      if (dropped) removedIds.push(dropped.id)
    }
    return { next: kept.slice(overflow), removedIds }
  }
  return { next: kept, removedIds }
}
