import { useMemo, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { ArrowRightLeft, Banknote, ChevronDown, Landmark, Pencil, Radio } from "lucide-react"
import { FilterDropdown } from "@/components/os/FilterDropdown.tsx"
import {
  applyCashPoolDeltas,
  buildPoolTransactionLog,
  CASH_POOL_META,
  DEFAULT_OCTOPUS_AUTO_ADD_AMOUNT,
  getCashPoolBalance,
  isAllowedPoolTransfer,
  roundCents,
  setCashPoolBalance,
  type PoolLogEntry,
} from "@/os/cash-pools.ts"
import { formatHkdDec, formatHkdInt, formatSignedHkdDec } from "@/os/format.ts"
import { useOs } from "@/os/store.tsx"
import type { CashPoolKey } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"
import { useBackdropClose } from "@/lib/use-backdrop-close.ts"

type TransferDraft = {
  from: CashPoolKey
  to: CashPoolKey
  title: string
  amount: string
}

type EditPoolDraft = {
  pool: CashPoolKey
  balance: string
  linkedCardId: string
  autoAddAmount: string
}

const OCTOPUS_PRESETS = [250, 500, 1000] as const

function transferTitle(from: CashPoolKey, to: CashPoolKey): string {
  if (from === "saving" && to === "cash") return "Withdraw to Real Cash"
  if (from === "cash" && to === "saving") return "Deposit Real Cash to Saving"
  if (from === "saving" && to === "payme") return "Add Value to PayMe"
  return "Transfer PayMe to Saving"
}

export function CashPoolsSection() {
  const os = useOs()
  const [transfer, setTransfer] = useState<TransferDraft | null>(null)
  const [editDraft, setEditDraft] = useState<EditPoolDraft | null>(null)
  const transferBackdrop = useBackdropClose(() => setTransfer(null))
  const editBackdrop = useBackdropClose(() => setEditDraft(null))

  const savingBal = getCashPoolBalance(os.cashAccounts, "saving")
  const octopusBal = getCashPoolBalance(os.cashAccounts, "octopus")
  const paymeBal = getCashPoolBalance(os.cashAccounts, "payme")
  const cashBal = getCashPoolBalance(os.cashAccounts, "cash")
  const totalCash = roundCents(savingBal + octopusBal + paymeBal + cashBal)
  const positiveSum = Math.max(
    1,
    Math.max(0, savingBal) + Math.max(0, octopusBal) + Math.max(0, paymeBal) + Math.max(0, cashBal)
  )

  const linkedCard = os.octopusConfig.linkedCardId
    ? os.creditCards.find((card) => card.id === os.octopusConfig.linkedCardId) ?? null
    : null

  const poolLogs = useMemo(
    () => ({
      saving: buildPoolTransactionLog("saving", os.transactions, os.actionHistory, os.todayISO),
      octopus: buildPoolTransactionLog("octopus", os.transactions, os.actionHistory, os.todayISO),
      payme: buildPoolTransactionLog("payme", os.transactions, os.actionHistory, os.todayISO),
      cash: buildPoolTransactionLog("cash", os.transactions, os.actionHistory, os.todayISO),
    }),
    [os.actionHistory, os.todayISO, os.transactions]
  )

  function sharePct(balance: number): number {
    if (balance <= 0) return 0
    return Math.min(100, Math.round((balance / positiveSum) * 1000) / 10)
  }

  function openTransfer(from: CashPoolKey, to: CashPoolKey) {
    if (!os.ensureEditable()) return
    setTransfer({
      from,
      to,
      title: transferTitle(from, to),
      amount: "",
    })
  }

  function openEdit(pool: CashPoolKey) {
    if (!os.ensureEditable()) return
    const bal = getCashPoolBalance(os.cashAccounts, pool)
    setEditDraft({
      pool,
      balance: String(bal),
      linkedCardId: os.octopusConfig.linkedCardId ?? "",
      autoAddAmount: String(os.octopusConfig.autoAddAmount || DEFAULT_OCTOPUS_AUTO_ADD_AMOUNT),
    })
  }

  function submitTransfer() {
    if (!transfer || !os.ensureEditable()) return
    if (!isAllowedPoolTransfer(transfer.from, transfer.to)) return
    const amt = roundCents(Number(transfer.amount))
    const available = getCashPoolBalance(os.cashAccounts, transfer.from)
    if (!Number.isFinite(amt) || amt <= 0) return
    if (roundCents(amt - available) > 0) return
    const { from, to } = transfer
    const pending = os.setCashAccounts((prev) =>
      applyCashPoolDeltas(prev, {
        [from]: -amt,
        [to]: amt,
      })
    )
    os.afterPersist(pending, () => {
      os.recordAction(
        "Cash Pool Transfer",
        `${CASH_POOL_META[from].label} → ${CASH_POOL_META[to].label} (${formatHkdDec(amt)})`,
        "badge-cyan",
        {
          type: "pool-transfer",
          from,
          to,
          amount: amt,
        }
      )
      setTransfer(null)
    })
  }

  function submitEdit() {
    if (!editDraft || !os.ensureEditable()) return
    const nextBalance = roundCents(Number(editDraft.balance))
    if (!Number.isFinite(nextBalance)) return
    if (editDraft.pool !== "saving" && nextBalance < 0) return
    const prevBalance = getCashPoolBalance(os.cashAccounts, editDraft.pool)
    const balanceChanged = nextBalance !== prevBalance

    if (editDraft.pool === "octopus") {
      const nextAuto = roundCents(Math.max(0, Number(editDraft.autoAddAmount) || 0))
      const nextLinked = editDraft.linkedCardId.trim() || null
      os.setOctopusConfig({
        linkedCardId: nextLinked,
        autoAddAmount: nextAuto,
      })
    }

    if (balanceChanged) {
      const pool = editDraft.pool
      const pending = os.setCashAccounts((prev) => setCashPoolBalance(prev, pool, nextBalance))
      os.afterPersist(pending, () => {
        os.recordAction(
          "Cash Pool Updated",
          `${CASH_POOL_META[pool].label}: ${formatHkdDec(nextBalance)}`,
          "badge-blue",
          {
            type: "pool-balance",
            pool,
            prevBalance,
            nextBalance,
          }
        )
        setEditDraft(null)
      })
      return
    }

    os.toast(
      "Cash Pool Updated",
      `${CASH_POOL_META[editDraft.pool].label} settings saved`,
      "badge-blue"
    )
    setEditDraft(null)
  }

  const transferSourceBal = transfer ? getCashPoolBalance(os.cashAccounts, transfer.from) : 0
  const transferDestBal = transfer ? getCashPoolBalance(os.cashAccounts, transfer.to) : 0
  const transferAmt = transfer ? roundCents(Number(transfer.amount)) : 0
  const transferOverLimit = Boolean(
    transfer && Number.isFinite(transferAmt) && transferAmt > 0 && roundCents(transferAmt - transferSourceBal) > 0
  )
  const transferInvalid = !transfer || !Number.isFinite(transferAmt) || transferAmt <= 0 || transferOverLimit

  const octopusCardOptions = [
    { value: "", label: "Not linked" },
    ...os.creditCards.map((card) => ({ value: card.id, label: card.name })),
  ]

  return (
    <section
      aria-label="Cash Pools"
      className="init-reveal saas-card card-tone-green space-y-4 p-5"
      style={{ animationDelay: "0.05s" }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-subtle pb-3.5 sm:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-ink">Cash Pools</h2>
            <span className="rounded badge-green px-2 py-0.5 font-mono text-[10px]">4 Pools</span>
          </div>
          <p className="mt-0.5 text-xs text-ink-subtle">
            Split cash flow by wallet · Sum equals Dashboard Cash Flow
          </p>
        </div>
        <div
          className="premium-well ml-auto flex shrink-0 items-baseline gap-2 rounded-lg border border-accent-green/25 px-3 py-1.5 font-mono"
          style={{ ["--well-glow" as string]: "rgba(104, 211, 145, 0.14)" }}
        >
          <span className="text-[10px] tracking-wide text-ink-secondary uppercase">Cash Flow</span>
          <span className="text-sm font-semibold text-accent-green tabular-nums">
            {formatHkdDec(totalCash)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <PoolCard
          title="Saving Account"
          badgeLabel="FPS"
          badgeClass="badge-cyan"
          barClass="bg-gradient-to-r from-[#4b94d8] to-[#76b9f0]"
          poolRim="rgba(118, 185, 240, 0.4)"
          poolGlow="rgba(118, 185, 240, 0.13)"
          ringA="var(--accent-blue)"
          ringB="var(--accent-cyan)"
          icon={<Landmark className="h-4 w-4 text-accent-blue" />}
          balance={savingBal}
          share={sharePct(savingBal)}
          editAriaLabel="Edit Saving Account"
          onEdit={() => openEdit("saving")}
          logEntries={poolLogs.saving}
          actions={
            <>
              <button
                type="button"
                className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2.5 py-1 font-mono text-[11px] font-medium text-ink-soft transition-colors hover:border-strong hover:text-ink"
                onClick={() => openTransfer("saving", "payme")}
              >
                To PayMe
              </button>
              <button
                type="button"
                className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2.5 py-1 font-mono text-[11px] font-medium text-ink-soft transition-colors hover:border-strong hover:text-ink"
                onClick={() => openTransfer("saving", "cash")}
              >
                Withdraw Cash
              </button>
            </>
          }
        />

        <PoolCard
          title="Octopus Card"
          badgeLabel="Octopus"
          badgeClass="badge-orange"
          barClass="bg-gradient-to-r from-[#b8862e] to-[#dfbd6b]"
          poolRim="rgba(229, 153, 96, 0.42)"
          poolGlow="rgba(229, 153, 96, 0.13)"
          ringA="var(--accent-orange)"
          ringB="var(--accent-pink)"
          icon={<Radio className="h-4 w-4 text-accent-orange" />}
          balance={octopusBal}
          share={sharePct(octopusBal)}
          editAriaLabel="Edit Octopus"
          onEdit={() => openEdit("octopus")}
          logEntries={poolLogs.octopus}
          extra={
            <div className="flex items-center justify-between gap-2 rounded-lg border border-subtle/75 bg-surface/70 px-2.5 py-1 font-mono text-[11px] tabular-nums">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="shrink-0 text-ink-subtle">Card</span>
                <span className={cn("truncate font-semibold", linkedCard ? "text-ink" : "text-ink-subtle")}>
                  {linkedCard ? linkedCard.name : "Not linked"}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="text-ink-subtle">Auto</span>
                <span className="font-semibold text-accent-orange">
                  {os.octopusConfig.autoAddAmount > 0
                    ? formatHkdInt(os.octopusConfig.autoAddAmount)
                    : "Off"}
                </span>
              </div>
            </div>
          }
        />

        <PoolCard
          title="PayMe Wallet"
          badgeLabel="PayMe"
          badgeClass="badge-red"
          barClass="bg-gradient-to-r from-[#d8535d] to-[#f07178]"
          poolRim="rgba(240, 113, 120, 0.42)"
          poolGlow="rgba(240, 113, 120, 0.13)"
          ringA="var(--accent-red)"
          ringB="var(--accent-orange)"
          icon={
            <svg
              aria-hidden="true"
              className="h-4 w-4 text-accent-red"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M9 17V7h4a3 3 0 0 1 0 6H9" />
            </svg>
          }
          balance={paymeBal}
          share={sharePct(paymeBal)}
          editAriaLabel="Edit PayMe"
          onEdit={() => openEdit("payme")}
          logEntries={poolLogs.payme}
          actions={
            <>
              <button
                type="button"
                className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2.5 py-1 font-mono text-[11px] font-medium text-ink-soft transition-colors hover:border-strong hover:text-ink"
                onClick={() => openTransfer("saving", "payme")}
              >
                Add Value
              </button>
              <button
                type="button"
                disabled={paymeBal <= 0}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition-colors",
                  paymeBal > 0
                    ? "cursor-pointer border border-subtle bg-elevated text-ink-soft hover:border-strong hover:text-ink"
                    : "cursor-not-allowed border border-subtle bg-surface text-ink-subtle"
                )}
                onClick={() => openTransfer("payme", "saving")}
              >
                To Saving
              </button>
            </>
          }
        />

        <PoolCard
          title="Real Cash"
          badgeLabel="Cash"
          badgeClass="badge-green"
          barClass="bg-gradient-to-r from-[#45b876] to-[#68d391]"
          poolRim="rgba(104, 211, 145, 0.42)"
          poolGlow="rgba(104, 211, 145, 0.13)"
          ringA="var(--accent-green)"
          ringB="var(--accent-cyan)"
          icon={<Banknote className="h-4 w-4 text-accent-green" />}
          balance={cashBal}
          share={sharePct(cashBal)}
          editAriaLabel="Edit Real Cash"
          onEdit={() => openEdit("cash")}
          logEntries={poolLogs.cash}
          actions={
            <>
              <button
                type="button"
                className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2.5 py-1 font-mono text-[11px] font-medium text-ink-soft transition-colors hover:border-strong hover:text-ink"
                onClick={() => openTransfer("saving", "cash")}
              >
                Withdraw
              </button>
              <button
                type="button"
                disabled={cashBal <= 0}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition-colors",
                  cashBal > 0
                    ? "cursor-pointer border border-subtle bg-elevated text-ink-soft hover:border-strong hover:text-ink"
                    : "cursor-not-allowed border border-subtle bg-surface text-ink-subtle"
                )}
                onClick={() => openTransfer("cash", "saving")}
              >
                Deposit
              </button>
            </>
          }
        />
      </div>

      {transfer
        ? createPortal(
            <div
              className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
              {...transferBackdrop}
            >
          <div
            className="saas-card max-h-[90vh] w-full max-w-md overflow-y-auto p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">{transfer.title}</h3>
                <p className="mt-0.5 font-mono text-[11px] text-ink-subtle">
                  {CASH_POOL_META[transfer.from].label} → {CASH_POOL_META[transfer.to].label}
                </p>
              </div>
              <button
                type="button"
                className="cursor-pointer font-mono text-ink-secondary hover:text-ink"
                onClick={() => setTransfer(null)}
              >
                ✕
              </button>
            </div>
            <form
              className="mt-4 space-y-3 text-xs"
              onSubmit={(e) => {
                e.preventDefault()
                submitTransfer()
              }}
            >
              <div className="grid grid-cols-2 divide-x divide-subtle/80 rounded-lg border border-subtle bg-canvas font-mono tabular-nums">
                <div className="px-3 py-2">
                  <div className="text-[10px] text-ink-secondary">From · {CASH_POOL_META[transfer.from].label}</div>
                  <div className="mt-0.5 text-xs font-semibold text-ink">
                    {formatHkdDec(transferSourceBal)}
                  </div>
                </div>
                <div className="px-3 py-2">
                  <div className="text-[10px] text-ink-secondary">To · {CASH_POOL_META[transfer.to].label}</div>
                  <div className="mt-0.5 text-xs font-semibold text-accent-green">
                    {formatHkdDec(transferDestBal)}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between font-medium text-ink-secondary">
                  <label htmlFor="pool-transfer-amount">Transfer Amount (HK$)</label>
                  {transferSourceBal > 0 ? (
                    <button
                      type="button"
                      className="cursor-pointer font-mono text-[10px] text-accent-blue hover:underline"
                      onClick={() =>
                        setTransfer((prev) =>
                          prev ? { ...prev, amount: String(transferSourceBal) } : prev
                        )
                      }
                    >
                      Max ({formatHkdDec(transferSourceBal)})
                    </button>
                  ) : null}
                </div>
                <input
                  id="pool-transfer-amount"
                  required
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={transfer.amount}
                  onChange={(e) =>
                    setTransfer((prev) => (prev ? { ...prev, amount: e.target.value } : prev))
                  }
                  className={cn(
                    "w-full rounded-lg border bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder-ink-subtle placeholder:text-xs focus:outline-none",
                    transferOverLimit
                      ? "border-accent-red/60 focus:border-accent-red"
                      : "border-subtle focus:border-strong"
                  )}
                />
              </div>

              {transferOverLimit ? (
                <div role="alert" className="rounded-lg border border-accent-amber/50 bg-accent-amber/10 px-3 py-2 font-mono text-[11px] text-accent-amber">
                  Exceeds available {CASH_POOL_META[transfer.from].label} balance ({formatHkdDec(transferSourceBal)}).
                </div>
              ) : null}

              <div className="flex justify-end gap-2 border-t border-subtle pt-2">
                <button
                  type="button"
                  className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-ink-secondary hover:text-ink"
                  onClick={() => setTransfer(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={transferInvalid}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold",
                    transferInvalid
                      ? "cursor-not-allowed border border-subtle bg-surface text-ink-subtle"
                      : "btn-premium-cta cursor-pointer"
                  )}
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  <span>Confirm Transfer</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
          )
        : null}

      {editDraft
        ? createPortal(
            <div
              className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
              {...editBackdrop}
            >
          <div
            className="saas-card max-h-[90vh] w-full max-w-md overflow-y-auto p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Edit {CASH_POOL_META[editDraft.pool].label}
                </h3>
                <p className="mt-0.5 font-mono text-[11px] text-ink-subtle">
                  {editDraft.pool === "octopus"
                    ? "Update balance, linked credit card & auto add value"
                    : "Adjust pool balance to match actual account"}
                </p>
              </div>
              <button
                type="button"
                className="cursor-pointer font-mono text-ink-secondary hover:text-ink"
                onClick={() => setEditDraft(null)}
              >
                ✕
              </button>
            </div>
            <form
              className="mt-4 space-y-3 text-xs"
              onSubmit={(e) => {
                e.preventDefault()
                submitEdit()
              }}
            >
              <label className="block font-medium text-ink-secondary">
                Pool Balance (HK$)
                <input
                  required
                  type="number"
                  step="0.01"
                  min={editDraft.pool === "saving" ? undefined : 0}
                  value={editDraft.balance}
                  onChange={(e) =>
                    setEditDraft((prev) => (prev ? { ...prev, balance: e.target.value } : prev))
                  }
                  className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-ink focus:border-strong focus:outline-none"
                />
              </label>

              {editDraft.pool === "octopus" ? (
                <>
                  <div className="block font-medium text-ink-secondary">
                    Linked Credit Card (Auto Add Value)
                    <FilterDropdown
                      value={editDraft.linkedCardId}
                      options={octopusCardOptions}
                      ariaLabel="Linked Credit Card"
                      highlightNonDefault={false}
                      className="mt-1 w-full"
                      buttonClassName="w-full px-3 py-2 text-xs text-ink"
                      onChange={(linkedCardId) =>
                        setEditDraft((prev) => (prev ? { ...prev, linkedCardId } : prev))
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 font-medium text-ink-secondary">
                      <label htmlFor="octopus-auto-add-amount">Auto Add Value Amount (HK$)</label>
                      <span className="flex items-center gap-1">
                        {OCTOPUS_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            className="cursor-pointer rounded border border-subtle bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink-soft hover:border-strong hover:text-ink"
                            onClick={() =>
                              setEditDraft((prev) =>
                                prev ? { ...prev, autoAddAmount: String(preset) } : prev
                              )
                            }
                          >
                            ${preset}
                          </button>
                        ))}
                      </span>
                    </div>
                    <input
                      id="octopus-auto-add-amount"
                      required
                      type="number"
                      step="1"
                      min="0"
                      value={editDraft.autoAddAmount}
                      onChange={(e) =>
                        setEditDraft((prev) =>
                          prev ? { ...prev, autoAddAmount: e.target.value } : prev
                        )
                      }
                      className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-ink focus:border-strong focus:outline-none"
                    />
                  </div>
                </>
              ) : null}

              <div className="flex justify-end gap-2 border-t border-subtle pt-2">
                <button
                  type="button"
                  className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-ink-secondary hover:text-ink"
                  onClick={() => setEditDraft(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-premium-cta cursor-pointer rounded-lg px-3.5 py-1.5 font-semibold"
                >
                  Save Pool
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
          )
        : null}
    </section>
  )
}

function PoolCard({
  title,
  badgeLabel,
  badgeClass,
  barClass,
  poolRim,
  poolGlow,
  ringA,
  ringB,
  icon,
  balance,
  share,
  editAriaLabel,
  onEdit,
  logEntries,
  actions,
  extra,
}: {
  title: string
  badgeLabel: string
  badgeClass: string
  barClass: string
  poolRim: string
  poolGlow: string
  ringA: string
  ringB: string
  icon: ReactNode
  balance: number
  share: number
  editAriaLabel: string
  onEdit: () => void
  logEntries: PoolLogEntry[]
  actions?: ReactNode
  extra?: ReactNode
}) {
  const [logOpen, setLogOpen] = useState(false)
  const visibleLogs = logEntries.slice(0, 50)

  return (
    <div
      className="pool-card-item space-y-3 rounded-xl border border-subtle p-4 hover:border-strong sm:p-5"
      style={{
        ["--pool-rim" as string]: poolRim,
        ["--pool-glow" as string]: poolGlow,
      }}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="kpi-icon-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
            style={{
              ["--icon-ring-a" as string]: ringA,
              ["--icon-ring-b" as string]: ringB,
              ["--icon-ring-glow" as string]: poolRim,
            }}
          >
            <span className="kpi-icon-core">{icon}</span>
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-[15px] font-semibold tracking-tight text-ink">
                {title}
              </span>
              <span className={cn("rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold", badgeClass)}>
                {badgeLabel}
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          aria-label={editAriaLabel}
          title={editAriaLabel}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-subtle bg-surface px-2 py-1 font-mono text-[10px] text-accent-orange transition-colors hover:border-accent-orange/60"
          onClick={onEdit}
        >
          <Pencil className="h-3 w-3" />
          <span>Edit</span>
        </button>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
          <span
            className={cn(
              "text-lg font-bold tracking-tight sm:text-xl",
              balance < 0 ? "text-accent-red" : "text-ink"
            )}
          >
            {formatHkdDec(balance)}
          </span>
          <span className="text-[11px] text-ink-secondary">{share.toFixed(1)}% of cash</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
          <div
            className={cn("h-full transition-all duration-300", barClass)}
            style={{ width: `${share.toFixed(1)}%` }}
          />
        </div>
      </div>

      {extra}

      {actions ? (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">{actions}</div>
      ) : null}

      <div className="rounded-lg border border-subtle/75 bg-surface/50">
        <button
          type="button"
          aria-expanded={logOpen}
          aria-label={`Toggle ${title} transaction log`}
          className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-[11px] text-ink-secondary transition-colors hover:text-ink"
          onClick={() => setLogOpen((prev) => !prev)}
        >
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <span>Transaction Log</span>
            <span className="font-mono text-[10px] text-ink-subtle tabular-nums">
              {logEntries.length > 0
                ? `${logEntries.length} ${logEntries.length === 1 ? "entry" : "entries"} · 1d`
                : "No entries (1d)"}
            </span>
          </span>
          <ChevronDown
            className={cn("h-3.5 w-3.5 shrink-0 transition-transform duration-150", logOpen && "rotate-180")}
          />
        </button>
        {logOpen ? (
          <div className="max-h-64 overflow-y-auto border-t border-subtle/75 px-3 py-2.5 text-[11px]">
            {visibleLogs.length > 0 ? (
              <ul className="divide-y divide-subtle/50 rounded-md border border-subtle/60 bg-canvas/70">
                {visibleLogs.map((item) => (
                  <li
                    key={item.id}
                    className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-2.5 py-1.5"
                  >
                    <span className="font-mono text-[10px] whitespace-nowrap text-ink-subtle tabular-nums">
                      {item.timeHm ? `${item.date} ${item.timeHm}` : item.date}
                    </span>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-ink-body" title={item.description}>
                        {item.description}
                      </span>
                      {item.tag ? (
                        <span className="shrink-0 rounded border border-subtle bg-elevated px-1 py-0.2 font-mono text-[9px] text-ink-secondary">
                          {item.tag}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={cn(
                        "font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums",
                        item.amount < 0 ? "text-accent-red" : "text-accent-green"
                      )}
                    >
                      {formatSignedHkdDec(item.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-mono text-[10px] text-ink-subtle">
                No transactions for this pool in the last 1 day.
              </p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}
