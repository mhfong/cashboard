import { useMemo } from "react"
import { CycleToggle } from "@/components/os/CycleToggle.tsx"
import { DatePickerField } from "@/components/os/DatePickerField.tsx"
import { DescriptionSuggestInput } from "@/components/os/DescriptionSuggestInput.tsx"
import { FilterDropdown } from "@/components/os/FilterDropdown.tsx"
import { evaluateAmountFormula, isAmountFormula } from "@/os/amount-formula.ts"
import { getCashPoolBalance, poolKeyForPaymentMethod, roundCents } from "@/os/cash-pools.ts"
import { formatHkdDec } from "@/os/format.ts"
import { resolveTransactionStatus } from "@/os/logic.ts"
import { paymentMethodOptions } from "@/os/payment-methods.ts"
import type { CashAccount, CreditCard, OctopusPoolConfig, Transaction, TxDraft } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"
import { useBackdropClose } from "@/lib/use-backdrop-close.ts"

const REMINDER_BOX_CLASS =
  "mt-2 rounded-lg border border-accent-amber/50 bg-accent-amber/10 px-3 py-2 font-mono text-[11px] font-normal text-accent-amber tabular-nums"

const TX_MODAL_CATEGORIES = [
  "Food",
  "Home",
  "Travel",
  "Card Collecting",
  "Transport",
  "Entertainment",
  "Bills",
  "Gambling",
  "Tax",
  "Others",
  "Salary",
  "IBKR Deposit",
  "IBKR Withdrawal",
  "Loan",
] as const

export function TransactionModal({
  draft,
  todayISO,
  transactions,
  creditCards,
  cashAccounts,
  octopusConfig,
  onChange,
  onClose,
  onSave,
  onDelete,
}: {
  draft: TxDraft
  todayISO: string
  transactions: Transaction[]
  creditCards: CreditCard[]
  cashAccounts: CashAccount[]
  octopusConfig: OctopusPoolConfig
  onChange: (next: TxDraft) => void
  onClose: () => void
  onSave: () => void
  onDelete: (id: string) => void
}) {
  const previousTx = draft.id ? transactions.find((tx) => tx.id === draft.id) ?? null : null
  const modalBackdrop = useBackdropClose(onClose)
  const amountEvaluated = evaluateAmountFormula(draft.amount)
  const amountIsFormula = isAmountFormula(draft.amount)
  const amountInvalid = Boolean(draft.amount.trim() && (amountEvaluated === null || amountEvaluated <= 0))
  const resolvedStatus = resolveTransactionStatus({
    flow: draft.flow,
    source: draft.source,
    creditCards,
    previous: previousTx,
  })
  const methodOptions = useMemo(
    () => paymentMethodOptions(draft.source, creditCards),
    [draft.source, creditCards]
  )
  const selectedPool = poolKeyForPaymentMethod(draft.source)
  const prevPool = previousTx ? poolKeyForPaymentMethod(previousTx.source) : null
  const effectivePoolBalance = selectedPool
    ? roundCents(
        getCashPoolBalance(cashAccounts, selectedPool) -
          (previousTx && prevPool === selectedPool ? Number(previousTx.amount) || 0 : 0)
      )
    : null

  const spendAmount =
    draft.flow === "expense" && amountEvaluated !== null && amountEvaluated > 0
      ? roundCents(amountEvaluated)
      : 0
  const isUnchangedEdit = Boolean(
    previousTx &&
      prevPool === selectedPool &&
      roundCents(Number(previousTx.amount) || 0) === -spendAmount
  )
  const cashInsufficient = Boolean(
    selectedPool === "cash" &&
      spendAmount > 0 &&
      !isUnchangedEdit &&
      effectivePoolBalance !== null &&
      roundCents(spendAmount - effectivePoolBalance) > 0
  )
  const paymeTopUpAmount =
    selectedPool === "payme" &&
    spendAmount > 0 &&
    !isUnchangedEdit &&
    effectivePoolBalance !== null &&
    roundCents(spendAmount - Math.max(0, effectivePoolBalance)) > 0
      ? roundCents(spendAmount - Math.max(0, effectivePoolBalance))
      : 0
  const linkedOctopusCard = octopusConfig.linkedCardId
    ? creditCards.find((card) => card.id === octopusConfig.linkedCardId) ?? null
    : null
  const octopusShortfall =
    selectedPool === "octopus" &&
    spendAmount > 0 &&
    !isUnchangedEdit &&
    effectivePoolBalance !== null &&
    roundCents(spendAmount - effectivePoolBalance) > 0
      ? roundCents(spendAmount - effectivePoolBalance)
      : 0
  const octopusTopUpAmount =
    octopusShortfall > 0 && linkedOctopusCard && octopusConfig.autoAddAmount > 0
      ? roundCents(
          Math.ceil(octopusShortfall / octopusConfig.autoAddAmount) * octopusConfig.autoAddAmount
        )
      : 0

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" {...modalBackdrop}>
      <div className="saas-card max-h-[90vh] w-full max-w-md overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-subtle pb-3">
          <div>
            <h3 className="text-sm font-semibold text-white">{draft.id ? "Edit Transaction" : "Add Transaction"}</h3>
            <p className="mt-0.5 font-mono text-[11px] text-[#64748b]">{draft.id ?? "New Entry"}</p>
          </div>
          <button type="button" className="cursor-pointer font-mono text-[#94a3b8] hover:text-white" onClick={onClose}>✕</button>
        </div>
        <form className="mt-4 space-y-3 text-xs" onSubmit={(e) => { e.preventDefault(); onSave() }}>
          <div>
            <label className="mb-1 block font-medium text-[#94a3b8]">Type</label>
            <CycleToggle
              value={draft.flow}
              options={[
                { value: "expense", label: "Expense (-)", toneClass: "font-semibold text-accent-red" },
                { value: "income", label: "Income (+)", toneClass: "font-semibold text-accent-green" },
              ]}
              ariaLabel="Transaction type"
              className={cn(
                "grid w-full grid-cols-2 font-mono",
                draft.flow === "expense"
                  ? "border-accent-red/40 bg-accent-red/10 hover:bg-accent-red/15"
                  : "border-accent-green/40 bg-accent-green/10 hover:bg-accent-green/15"
              )}
              onChange={(flow) =>
                onChange({
                  ...draft,
                  flow,
                  status: resolveTransactionStatus({
                    flow,
                    source: draft.source,
                    creditCards,
                    previous: previousTx,
                  }),
                })
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <DatePickerField
              value={draft.date}
              todayISO={todayISO}
              onChange={(date) => onChange({ ...draft, date })}
            />
            <label className="mb-1 block font-medium text-[#94a3b8]">
              <span className="flex items-center justify-between gap-2">
                <span>Amount (HK$)</span>
                {amountIsFormula && amountEvaluated !== null && amountEvaluated > 0 ? (
                  <span className="font-mono text-[11px] font-normal text-accent-green">= {amountEvaluated.toFixed(2)}</span>
                ) : null}
              </span>
              <input
                required
                placeholder="0.00"
                type="text"
                inputMode="decimal"
                value={draft.amount}
                onChange={(e) => onChange({ ...draft, amount: e.target.value })}
                onBlur={() => {
                  if (!amountIsFormula) return
                  if (amountEvaluated !== null && amountEvaluated > 0) {
                    onChange({ ...draft, amount: String(amountEvaluated) })
                  }
                }}
                className={cn(
                  "mt-1 w-full rounded-lg border bg-canvas px-3 py-2 font-mono text-white placeholder-[#64748b] focus:outline-none",
                  amountInvalid ? "border-accent-red/60 focus:border-accent-red" : "border-subtle focus:border-strong"
                )}
              />
            </label>
          </div>
          <DescriptionSuggestInput
            value={draft.description}
            transactions={transactions}
            onChange={(description) => onChange({ ...draft, description })}
            renderDetail={(item) => [item.category, item.source].filter(Boolean).join(" · ")}
            onSelectSuggestion={(item) => {
              const nextCategory = item.category || draft.category
              const nextSource = item.source || draft.source
              onChange({
                ...draft,
                description: item.description,
                category: nextCategory,
                source: nextSource,
                status: resolveTransactionStatus({
                  flow: draft.flow,
                  source: nextSource,
                  creditCards,
                  previous: previousTx,
                }),
              })
            }}
          />
          <div className={cn("grid gap-3", draft.flow === "expense" ? "grid-cols-2" : "grid-cols-1")}>
            <div className="mb-1 block font-medium text-[#94a3b8]">Category
              <FilterDropdown
                value={draft.category}
                options={TX_MODAL_CATEGORIES.map((c) => ({ value: c, label: c }))}
                ariaLabel="Category"
                highlightNonDefault={false}
                className="mt-1 w-full"
                buttonClassName="w-full px-3 py-2 text-xs text-white"
                onChange={(category) => onChange({ ...draft, category })}
              />
            </div>
            {draft.flow === "expense" ? (
              <div className="mb-1 block font-medium text-[#94a3b8]">Status
                <div
                  aria-label={`Status: ${resolvedStatus}`}
                  title={
                    resolvedStatus === "Pending"
                      ? "Credit card expenses stay Pending until Pay Due is clicked"
                      : "Non-credit payment methods are automatically Paid"
                  }
                  className="mt-1 flex items-center justify-between rounded-lg border border-subtle bg-canvas/70 px-3 py-2 text-xs"
                >
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                      resolvedStatus === "Paid" ? "badge-green" : "badge-amber"
                    )}
                  >
                    {resolvedStatus}
                  </span>
                  <span className="font-mono text-[10px] text-[#64748b]">Auto</span>
                </div>
              </div>
            ) : null}
          </div>
          <div className="mb-1 block font-medium text-[#94a3b8]">Payment Method
            <FilterDropdown
              value={draft.source}
              options={methodOptions.map((method) => ({ value: method, label: method }))}
              ariaLabel="Payment Method"
              placeholder="Select a payment method"
              highlightNonDefault={false}
              menuPlacement="top"
              className="mt-1 w-full"
              buttonClassName="w-full px-3 py-2 text-xs text-white"
              onChange={(source) =>
                onChange({
                  ...draft,
                  source,
                  status: resolveTransactionStatus({
                    flow: draft.flow,
                    source,
                    creditCards,
                    previous: previousTx,
                  }),
                })
              }
            />
            {selectedPool === "cash" && draft.flow === "expense" && effectivePoolBalance !== null ? (
              cashInsufficient ? (
                <div role="alert" className={REMINDER_BOX_CLASS}>
                  Insufficient Real Cash ({formatHkdDec(effectivePoolBalance)} available, need {formatHkdDec(spendAmount)}). Withdraw from Saving Account on Billing first.
                </div>
              ) : (
                <div className="mt-1.5 font-mono text-[10px] font-normal text-[#64748b] tabular-nums">
                  Real Cash available: {formatHkdDec(effectivePoolBalance)}
                </div>
              )
            ) : null}
            {paymeTopUpAmount > 0 && effectivePoolBalance !== null ? (
              <div className={REMINDER_BOX_CLASS}>
                PayMe ({formatHkdDec(effectivePoolBalance)}) will auto top-up {formatHkdDec(paymeTopUpAmount)} from Saving Account.
              </div>
            ) : null}
            {octopusShortfall > 0 && effectivePoolBalance !== null ? (
              octopusTopUpAmount > 0 && linkedOctopusCard ? (
                <div className={REMINDER_BOX_CLASS}>
                  Octopus ({formatHkdDec(effectivePoolBalance)}) will auto add {formatHkdDec(octopusTopUpAmount)} via {linkedOctopusCard.name}.
                </div>
              ) : (
                <div className={REMINDER_BOX_CLASS}>
                  Octopus ({formatHkdDec(effectivePoolBalance)}) is below this amount. Link a card in Billing → Cash Pools for auto add value.
                </div>
              )
            ) : null}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-subtle pt-2">
            {draft.id ? (
              <button
                type="button"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg badge-red px-3 py-1.5 font-semibold hover:opacity-90"
                onClick={() => {
                  const id = draft.id
                  if (!id) return
                  onClose()
                  onDelete(id)
                }}
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
                <span>Delete</span>
              </button>
            ) : <span />}
            <div className="ml-auto flex items-center gap-2">
              <button type="button" className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-[#94a3b8] hover:text-white" onClick={onClose}>Cancel</button>
              <button
                type="submit"
                disabled={cashInsufficient}
                className={cn(
                  "rounded-lg px-3.5 py-1.5 font-semibold",
                  cashInsufficient
                    ? "cursor-not-allowed border border-subtle bg-surface text-[#64748b]"
                    : "cursor-pointer bg-accent-orange text-[#13151a] hover:bg-[#eda772]"
                )}
              >
                {draft.id ? "Save Changes" : "Add Transaction"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
