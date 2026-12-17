import { useCallback } from "react"
import { evaluateAmountFormula } from "@/os/amount-formula.ts"
import {
  planEditTransactionCashEffects,
  planNewTransactionsCashEffects,
} from "@/os/cash-pools.ts"
import { formatSignedHkdDec } from "@/os/format.ts"
import {
  categoryFromLedger,
  isExcludedKpiCategory,
  nextTxId,
  resolveTransactionStatus,
} from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import { useOs } from "@/os/store.tsx"
import type { Transaction } from "@/os/types.ts"

export function useTransactionActions() {
  const os = useOs()

  const saveTx = useCallback(() => {
    const draft = os.txModal
    if (!draft || !os.ensureEditable()) return
    const evaluated = evaluateAmountFormula(draft.amount)
    const amount = evaluated !== null && evaluated > 0 ? evaluated : 0
    if (!amount || !draft.description.trim()) return
    const signed = draft.flow === "income" ? amount : -amount
    const source = canonicalPaymentMethod(draft.source)

    if (draft.id) {
      const previous = os.transactions.find((tx) => tx.id === draft.id)
      if (!previous) return
      const snapshot = { ...previous }
      const sourceChanged = canonicalPaymentMethod(previous.source) !== source
      const nextCategory = categoryFromLedger(draft.category, draft.flow, draft.description)
      const status = resolveTransactionStatus({
        flow: draft.flow,
        source,
        creditCards: os.creditCards,
        previous,
      })
      const updatedTx: Transaction = {
        ...snapshot,
        date: draft.date,
        amount: signed,
        description: draft.description,
        category: nextCategory,
        status,
        source,
        excludeFromChart: Boolean(snapshot.excludeFromChart) || isExcludedKpiCategory(nextCategory),
        accountId: sourceChanged ? null : snapshot.accountId,
      }
      const plan = planEditTransactionCashEffects({
        before: snapshot,
        after: updatedTx,
        existingTransactions: os.transactions,
        cashAccounts: os.cashAccounts,
        creditCards: os.creditCards,
        octopusConfig: os.octopusConfig,
      })
      if (!plan.ok) {
        os.toast("Insufficient Real Cash", plan.error, "badge-red")
        return
      }
      const pending = os.setTransactions(
        (prev) => [...plan.extraTxs, ...prev.map((tx) => (tx.id === draft.id ? updatedTx : tx))],
        {
          extraCashDeltas: plan.extraCashDeltas,
          adjustCardTxIds: plan.extraTxs.map((tx) => tx.id),
        }
      )
      os.afterPersist(pending, () => {
        const suffix = plan.notes.length ? ` · ${plan.notes.join(" · ")}` : ""
        os.recordAction("Transaction Updated", `${draft.description}${suffix}`, "badge-blue", {
          type: "tx-update",
          before: snapshot,
          after: updatedTx,
          ...(plan.extraTxs.length ? { extraTxs: plan.extraTxs } : {}),
          ...(plan.extraCashDeltas ? { extraCashDeltas: plan.extraCashDeltas } : {}),
        })
        os.setTxModal(null)
      })
      return
    }

    const createdId = nextTxId(os.transactions)
    const nextCategory = categoryFromLedger(draft.category, draft.flow, draft.description)
    const status = resolveTransactionStatus({
      flow: draft.flow,
      source,
      creditCards: os.creditCards,
    })
    const resolvedPendingKey = draft.pendingKey
    const createdTx: Transaction = {
      id: createdId,
      date: draft.date,
      amount: signed,
      description: draft.description,
      category: nextCategory,
      status,
      source,
      createdAt: draft.pendingCreatedAt ?? new Date().toISOString(),
      excludeFromChart: isExcludedKpiCategory(nextCategory),
    }
    const plan = planNewTransactionsCashEffects({
      incomingTxs: [createdTx],
      existingTransactions: os.transactions,
      cashAccounts: os.cashAccounts,
      creditCards: os.creditCards,
      octopusConfig: os.octopusConfig,
    })
    if (!plan.ok) {
      os.toast("Insufficient Real Cash", plan.error, "badge-red")
      return
    }
    const pending = os.setTransactions((prev) => [createdTx, ...plan.extraTxs, ...prev], {
      extraCashDeltas: plan.extraCashDeltas,
      adjustCardTxIds: plan.extraTxs.map((tx) => tx.id),
    })
    if (resolvedPendingKey) os.resolvePendingKeys([resolvedPendingKey], "confirmed")
    os.afterPersist(pending, () => {
      const suffix = plan.notes.length ? ` · ${plan.notes.join(" · ")}` : ""
      os.recordAction(
        "Transaction Added",
        `${draft.description} (${formatSignedHkdDec(signed)})${suffix}`,
        signed > 0 ? "badge-green" : "badge-orange",
        {
          type: "tx-add",
          tx: createdTx,
          ...(resolvedPendingKey ? { pendingKey: resolvedPendingKey } : {}),
          ...(plan.extraTxs.length ? { extraTxs: plan.extraTxs } : {}),
          ...(plan.extraCashDeltas ? { extraCashDeltas: plan.extraCashDeltas } : {}),
        }
      )
      os.setTxModal(null)
    })
  }, [os])

  const openEdit = useCallback(
    (tx: Transaction) => {
      os.setTxModal({
        id: tx.id,
        flow: tx.amount < 0 ? "expense" : "income",
        date: tx.date,
        amount: String(Math.abs(tx.amount)),
        description: tx.description,
        category: categoryFromLedger(tx.category, tx.amount > 0 ? "income" : "expense", tx.description),
        status: tx.amount > 0 ? "Settled" : tx.status === "Pending" ? "Pending" : "Paid",
        source: canonicalPaymentMethod(tx.source),
      })
    },
    [os]
  )

  const copyTx = useCallback(
    (tx: Transaction) => {
      if (!os.ensureEditable()) return
      const flow = tx.amount < 0 ? "expense" : "income"
      const source = canonicalPaymentMethod(tx.source)
      os.setTxModal({
        id: null,
        flow,
        date: os.todayISO,
        amount: String(Math.abs(tx.amount)),
        description: tx.description,
        category: categoryFromLedger(tx.category, flow, tx.description),
        status: resolveTransactionStatus({
          flow,
          source,
          creditCards: os.creditCards,
        }),
        source,
      })
    },
    [os]
  )

  const deleteTx = useCallback(
    (id: string) => {
      if (!os.ensureEditable()) return
      const index = os.transactions.findIndex((tx) => tx.id === id)
      const removed = index >= 0 ? os.transactions[index] : undefined
      if (!removed) return
      const pending = os.setTransactions((prev) => prev.filter((tx) => tx.id !== id))
      if (os.txDrawerId === id) os.setTxDrawerId(null)
      os.afterPersist(pending, () => {
        os.recordAction("Transaction Deleted", removed.description, "badge-red", {
          type: "tx-delete",
          tx: removed,
          index,
        })
      })
    },
    [os]
  )

  return { saveTx, openEdit, copyTx, deleteTx }
}
