import { useEffect, useId, useMemo, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react"
import { DisabledPreviewTooltip } from "@/components/os/DisabledPreviewTooltip.tsx"
import { daysBetweenIso, formatHkdInt, formatSignedHkdDec } from "@/os/format.ts"
import {
  dueCountdownLabel,
  getCardPostSpent,
  getCardStatementDue,
  type BorrowCheckResult,
} from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import type { CreditCard, Transaction } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

function cardCycleTransactions(card: CreditCard, transactions: Transaction[]) {
  const cutDate = card.statementDate.trim()
  const cardKey = canonicalPaymentMethod(card.name).toLowerCase()
  const before: Transaction[] = []
  const after: Transaction[] = []
  let beforeNet = 0
  let afterNet = 0
  for (const tx of transactions) {
    if (String(tx.status ?? "").trim().toLowerCase() !== "pending") continue
    const sameCard =
      (card.accountId && tx.accountId && tx.accountId === card.accountId) ||
      canonicalPaymentMethod(tx.source).toLowerCase() === cardKey
    if (!sameCard) continue
    if (!cutDate || tx.date <= cutDate) {
      before.push(tx)
      beforeNet += tx.amount
    } else {
      after.push(tx)
      afterNet += tx.amount
    }
  }
  const byDateDesc = (a: Transaction, b: Transaction) =>
    b.date.localeCompare(a.date) || b.id.localeCompare(a.id)
  before.sort(byDateDesc)
  after.sort(byDateDesc)
  return {
    before,
    after,
    beforeNet: Math.round(beforeNet * 100) / 100,
    afterNet: Math.round(afterNet * 100) / 100,
  }
}

function EmvSmartChip() {
  const uid = useId()
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5" aria-hidden="true">
      <svg className="h-[22px] w-[28px] shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]" viewBox="0 0 28 22" fill="none">
        <defs>
          <linearGradient id={`${uid}-chip`} x1="0" y1="0" x2="28" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f7d794" />
            <stop offset="45%" stopColor="#e5a95c" />
            <stop offset="100%" stopColor="#9c6b30" />
          </linearGradient>
        </defs>
        <rect x="0.5" y="0.5" width="27" height="21" rx="4" fill={`url(#${uid}-chip)`} fillOpacity="0.88" stroke="#fde68a" strokeOpacity="0.45" />
        <path d="M9.5 1v20M18.5 1v20M1 7.5h8.5M18.5 7.5H27M1 14.5h8.5M18.5 14.5H27" stroke="#1b1e26" strokeOpacity="0.42" strokeWidth="1" />
        <rect x="9.5" y="6.5" width="9" height="9" rx="1.8" stroke="#1b1e26" strokeOpacity="0.38" strokeWidth="1" />
      </svg>
      <svg className="hidden h-3.5 w-3.5 shrink-0 text-ink-secondary/75 sm:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M6.5 9.5a4 4 0 0 1 0 5" />
        <path d="M10.5 7a7.5 7.5 0 0 1 0 10" />
        <path d="M14.5 4.5a11 11 0 0 1 0 15" />
      </svg>
    </span>
  )
}

export function BillingCardItem({
  card,
  availableCash,
  borrowCheck,
  transactions,
  onEdit,
  onBorrow,
  onPay,
  todayISO,
  reordering = false,
  isDragging = false,
  isDragOver = false,
  canMovePrev = false,
  canMoveNext = false,
  onStartDrag,
  onMovePrev,
  onMoveNext,
}: {
  card: CreditCard
  availableCash: number
  borrowCheck: BorrowCheckResult
  transactions: Transaction[]
  onEdit: () => void
  onBorrow: () => void
  onPay: () => void
  todayISO: string
  reordering?: boolean
  isDragging?: boolean
  isDragOver?: boolean
  canMovePrev?: boolean
  canMoveNext?: boolean
  onStartDrag?: (clientX: number, clientY: number, immediate: boolean) => void
  onMovePrev?: () => void
  onMoveNext?: () => void
}) {
  const down = useRef({ x: 0, y: 0, hadSelection: false })
  const editTimer = useRef<number | null>(null)
  const [logOpen, setLogOpen] = useState(false)
  const cycleTxs = useMemo(() => cardCycleTransactions(card, transactions), [card, transactions])

  useEffect(() => () => {
    if (editTimer.current) window.clearTimeout(editTimer.current)
  }, [])

  const stmtDue = getCardStatementDue(card)
  const canPay = stmtDue > 0 && availableCash >= stmtDue
  const postSpent = getCardPostSpent(card)
  const totalSpent = stmtDue + postSpent
  const limit = Math.max(1, Number(card.creditLimit) || 1)
  const beforePct = Math.min(100, (stmtDue / limit) * 100)
  const afterPct = Math.min(Math.max(0, 100 - beforePct), (postSpent / limit) * 100)
  const maxBorrow = borrowCheck.maxBorrow
  const canBorrow = borrowCheck.canBorrow
  const daysToDue = daysBetweenIso(todayISO, card.dueDate)
  const isCriticalDue = stmtDue > 0 && daysToDue <= 3
  const isSoonDue = stmtDue > 0 && daysToDue > 3 && daysToDue <= 7
  const dueCountdown = dueCountdownLabel(daysToDue)
  const duePillClass =
    stmtDue <= 0
      ? "badge-green"
      : isCriticalDue
        ? "badge-red shadow-[0_0_10px_rgba(240,113,120,0.28)]"
        : isSoonDue
          ? "badge-amber shadow-[0_0_10px_rgba(236,196,107,0.2)]"
          : "badge-green"
  const borrowLabel = borrowCheck.borrowedThisMonth ? "Borrowed" : maxBorrow > 0 ? "Borrow" : "No Borrow"
  const payDisabledReasons =
    stmtDue <= 0
      ? ["No due this cycle"]
      : [`Short ${formatHkdInt(Math.max(0, stmtDue - availableCash))}`]

  function clearEditTimer() {
    if (editTimer.current) {
      window.clearTimeout(editTimer.current)
      editTimer.current = null
    }
  }

  return (
    <div
      data-card-id={card.id}
      title={reordering ? "Drag onto another card to swap positions" : "Click card to edit details"}
      style={{
        ["--metal-rim" as string]: isCriticalDue
          ? "rgba(240, 113, 120, 0.55)"
          : isSoonDue
            ? "rgba(236, 196, 107, 0.45)"
            : "rgba(118, 185, 240, 0.34)",
        ["--metal-glow" as string]: isCriticalDue
          ? "rgba(240, 113, 120, 0.16)"
          : isSoonDue
            ? "rgba(236, 196, 107, 0.14)"
            : "rgba(118, 185, 240, 0.12)",
      }}
      className={cn(
        "billing-card-item cursor-pointer space-y-3.5 rounded-xl border p-4 sm:p-5",
        isCriticalDue ? "border-accent-red/50 threshold-row-crit" : "border-subtle hover:border-accent-orange/60",
        reordering && "is-editing-reorder",
        isDragging && "card-dragging",
        isDragOver && "card-drag-over"
      )}
      onPointerDown={(e) => {
        if (reordering) {
          if (e.button !== 0) return
          const target = e.target as HTMLElement | null
          if (target?.closest("button")) return
          const isGrip = Boolean(target?.closest(".card-grip"))
          if (isGrip || e.pointerType === "mouse") {
            if (isGrip) e.preventDefault()
            onStartDrag?.(e.clientX, e.clientY, isGrip)
          }
          return
        }
        const sel = window.getSelection()
        down.current = {
          x: e.clientX,
          y: e.clientY,
          hadSelection: Boolean(sel && sel.toString().trim().length > 0),
        }
      }}
      onClick={(e) => {
        if (reordering) return
        if ((e.target as HTMLElement).closest("button")) return
        const moved = Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 4
        const sel = window.getSelection()
        const hasSelection = Boolean(sel && sel.toString().trim().length > 0)
        if (moved || hasSelection || down.current.hadSelection || e.shiftKey || e.detail > 1) {
          clearEditTimer()
          return
        }
        if ((e.target as HTMLElement).closest(".billing-card-text")) {
          clearEditTimer()
          return
        }
        clearEditTimer()
        editTimer.current = window.setTimeout(() => {
          editTimer.current = null
          const currentSel = window.getSelection()
          if (currentSel && currentSel.toString().trim().length > 0) return
          onEdit()
        }, 180)
      }}
    >
      <div className="flex items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            {reordering ? (
              <span
                role="button"
                tabIndex={-1}
                aria-label={`Drag to swap ${card.name}`}
                title="Drag to swap position"
                className="card-grip inline-flex h-7 w-7 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg border border-accent-orange/40 bg-accent-orange/10 text-accent-orange active:cursor-grabbing"
                onClick={(e) => e.stopPropagation()}
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
                  <circle cx="5" cy="3.5" r="1.2" /><circle cx="11" cy="3.5" r="1.2" /><circle cx="5" cy="8" r="1.2" /><circle cx="11" cy="8" r="1.2" /><circle cx="5" cy="12.5" r="1.2" /><circle cx="11" cy="12.5" r="1.2" />
                </svg>
              </span>
            ) : null}
            <EmvSmartChip />
            <span className="billing-card-text truncate text-[15px] font-semibold tracking-tight text-ink">{card.name}</span>
            {!reordering ? (
              <button
                type="button"
                title="Edit card details"
                className="billing-card-edit-hint inline-flex shrink-0 cursor-pointer items-center gap-1 font-mono text-[10px] text-accent-orange hover:underline"
                onClick={(e) => { e.stopPropagation(); onEdit() }}
              >
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
                <span>Edit</span>
              </button>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {reordering ? (
            <>
              <button
                type="button"
                disabled={!canMovePrev}
                aria-label={`Move ${card.name} earlier`}
                title="Swap with previous card"
                className={cn(
                  "inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors",
                  canMovePrev
                    ? "cursor-pointer border-subtle bg-elevated text-ink hover:border-accent-orange/60 hover:text-accent-orange"
                    : "cursor-not-allowed border-subtle/60 bg-surface text-ink-subtle/40"
                )}
                onClick={(e) => { e.stopPropagation(); onMovePrev?.() }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!canMoveNext}
                aria-label={`Move ${card.name} later`}
                title="Swap with next card"
                className={cn(
                  "inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors",
                  canMoveNext
                    ? "cursor-pointer border-subtle bg-elevated text-ink hover:border-accent-orange/60 hover:text-accent-orange"
                    : "cursor-not-allowed border-subtle/60 bg-surface text-ink-subtle/40"
                )}
                onClick={(e) => { e.stopPropagation(); onMoveNext?.() }}
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <>
              <DisabledPreviewTooltip disabled={!canBorrow} heading="Borrow Locked" reasons={borrowCheck.reasons}>
                <button
                  type="button"
                  title={canBorrow ? `1-time borrow max limit (${formatHkdInt(maxBorrow)}) this month` : undefined}
                  disabled={!canBorrow}
                  className={cn("rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold", canBorrow ? "badge-red cursor-pointer hover:opacity-90" : "cursor-not-allowed border border-subtle bg-surface text-ink-subtle")}
                  onClick={(e) => { e.stopPropagation(); onBorrow() }}
                >
                  {borrowLabel}
                </button>
              </DisabledPreviewTooltip>
              <DisabledPreviewTooltip disabled={!canPay} heading={stmtDue <= 0 ? "Paid" : "Insufficient Cash"} reasons={payDisabledReasons}>
                <button
                  type="button"
                  title={canPay ? `Pay statement due (${formatHkdInt(stmtDue)})` : undefined}
                  disabled={!canPay}
                  className={cn("rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold", canPay ? "badge-green cursor-pointer hover:opacity-90" : "cursor-not-allowed border border-subtle bg-surface text-ink-subtle")}
                  onClick={(e) => { e.stopPropagation(); onPay() }}
                >
                  {stmtDue > 0 ? "Pay Due" : "Paid"}
                </button>
              </DisabledPreviewTooltip>
            </>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
          <div className="flex items-center gap-2">
            <span className={cn("billing-card-text inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold", duePillClass)}>
              {stmtDue > 0 ? (
                isCriticalDue ? (
                  <svg className="h-3.5 w-3.5 shrink-0 text-accent-red" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
                ) : (
                  <svg className="h-3 w-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                )
              ) : null}
              <span>{stmtDue > 0 ? dueCountdown : "Settled"}</span>
            </span>
            <span className="billing-card-text text-[11px] text-ink-secondary">Due {card.dueDate}</span>
          </div>
          <div className="billing-card-text text-[11px] font-semibold text-ink">
            {formatHkdInt(totalSpent)}
            <span className="font-normal text-ink-subtle"> / {formatHkdInt(limit)}</span>
          </div>
        </div>
        <div className={cn("flex h-2 w-full overflow-hidden rounded-full bg-elevated", beforePct > 0 && afterPct > 0 && "gap-0.5")}>
          {beforePct > 0 ? <div title={`Before Statement: ${formatHkdInt(stmtDue)}`} className={cn("h-full transition-all duration-300", isCriticalDue ? "threshold-bar-crit" : "bg-gradient-to-r from-[#d8535d] to-[#f07178]")} style={{ width: `${beforePct.toFixed(2)}%` }} /> : null}
          {afterPct > 0 ? <div title={`After Statement: ${formatHkdInt(postSpent)}`} className="h-full bg-gradient-to-r from-[#56d4c8] to-[#76b9f0] transition-all duration-300" style={{ width: `${afterPct.toFixed(2)}%` }} /> : null}
        </div>
      </div>

      <div className="grid grid-cols-2 divide-x divide-subtle/80 rounded-lg border border-subtle/75 bg-surface/70 font-mono tabular-nums">
        <div className="px-3 py-2">
          <div className={cn("billing-card-text flex items-center gap-1.5 text-[10px]", isCriticalDue ? "font-semibold text-accent-red" : "text-ink-secondary")}>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-red" />
            <span className="truncate">Before Statement</span>
          </div>
          <div className={cn("billing-card-text mt-0.5 text-xs font-semibold sm:text-[13px]", isCriticalDue ? "text-accent-red" : "text-ink")}>{formatHkdInt(stmtDue)}</div>
        </div>
        <div className="px-3 py-2">
          <div className="billing-card-text flex items-center gap-1.5 text-[10px] text-ink-secondary">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-blue" />
            <span className="truncate">After · Cut {card.statementDate.slice(5)}</span>
          </div>
          <div className="billing-card-text mt-0.5 text-xs font-semibold text-ink sm:text-[13px]">{formatHkdInt(postSpent)}</div>
        </div>
      </div>

      <div className="rounded-lg border border-subtle/75 bg-surface/50" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          aria-expanded={logOpen}
          aria-label={`Toggle ${card.name} transaction log`}
          className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-[11px] text-ink-secondary transition-colors hover:text-ink"
          onClick={() => setLogOpen((prev) => !prev)}
        >
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <span>Transaction Log</span>
            <span className="font-mono text-[10px] text-ink-subtle tabular-nums">
              {cycleTxs.before.length + cycleTxs.after.length > 0
                ? `${cycleTxs.before.length} before · ${cycleTxs.after.length} after`
                : "No pending entries"}
            </span>
          </span>
          <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 transition-transform duration-150", logOpen && "rotate-180")} />
        </button>
        {logOpen ? (
          <div className="max-h-64 space-y-3 overflow-y-auto border-t border-subtle/75 px-3 py-2.5 text-[11px]">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                <span className="flex min-w-0 items-center gap-1.5 font-semibold text-accent-blue">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-blue" />
                  <span className="truncate">After Statement (&gt; {card.statementDate})</span>
                </span>
                <span className={cn("shrink-0 font-semibold whitespace-nowrap tabular-nums", cycleTxs.afterNet < 0 ? "text-accent-red" : cycleTxs.afterNet > 0 ? "text-accent-green" : "text-ink-subtle")}>
                  {cycleTxs.after.length ? formatSignedHkdDec(cycleTxs.afterNet) : formatSignedHkdDec(0)}
                </span>
              </div>
              {cycleTxs.after.length ? (
                <ul className="divide-y divide-subtle/50 rounded-md border border-subtle/60 bg-canvas/70">
                  {cycleTxs.after.map((tx) => (
                    <li key={tx.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-2.5 py-1.5">
                      <span className="font-mono text-[10px] whitespace-nowrap text-ink-subtle tabular-nums">{tx.date}</span>
                      <span className="truncate text-ink-body" title={tx.description}>{tx.description}</span>
                      <span className={cn("font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums", tx.amount < 0 ? "text-accent-red" : "text-accent-green")}>
                        {formatSignedHkdDec(tx.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-mono text-[10px] text-ink-subtle">No pending transactions after statement cut.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                <span className="flex min-w-0 items-center gap-1.5 font-semibold text-accent-red">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-red" />
                  <span className="truncate">Before Statement (≤ {card.statementDate})</span>
                </span>
                <span className={cn("shrink-0 font-semibold whitespace-nowrap tabular-nums", cycleTxs.beforeNet < 0 ? "text-accent-red" : cycleTxs.beforeNet > 0 ? "text-accent-green" : "text-ink-subtle")}>
                  {cycleTxs.before.length ? formatSignedHkdDec(cycleTxs.beforeNet) : formatSignedHkdDec(0)}
                </span>
              </div>
              {cycleTxs.before.length ? (
                <ul className="divide-y divide-subtle/50 rounded-md border border-subtle/60 bg-canvas/70">
                  {cycleTxs.before.map((tx) => (
                    <li key={tx.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-2.5 py-1.5">
                      <span className="font-mono text-[10px] whitespace-nowrap text-ink-subtle tabular-nums">{tx.date}</span>
                      <span className="truncate text-ink-body" title={tx.description}>{tx.description}</span>
                      <span className={cn("font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums", tx.amount < 0 ? "text-accent-red" : "text-accent-green")}>
                        {formatSignedHkdDec(tx.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-mono text-[10px] text-ink-subtle">No pending transactions before statement cut.</p>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
