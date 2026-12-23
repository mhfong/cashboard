import { RefreshCw } from "lucide-react"
import { CategoryIcon } from "@/os/BrandMark.tsx"
import { formatSignedHkdDec, formatTimeHm } from "@/os/format.ts"
import { categoryMeta } from "@/os/logic.ts"
import type { PendingConfirmation } from "@/os/pending-confirmations.ts"
import { cn } from "@/lib/utils.ts"

export function PendingConfirmationsCard({
  items,
  onConfirmBatch,
  onEdit,
  onDismiss,
  onRefresh,
  refreshing = false,
}: {
  items: readonly PendingConfirmation[]
  onConfirmBatch: (items: readonly PendingConfirmation[]) => void
  onEdit: (item: PendingConfirmation) => void
  onDismiss: (item: PendingConfirmation) => void
  onRefresh?: () => void
  refreshing?: boolean
}) {
  return (
    <section
      id="pending-confirm-section"
      aria-label="Pending to Confirm"
      className={cn(
        "init-reveal saas-card space-y-3 p-4 sm:p-5",
        items.length > 0 ? "card-tone-amber border-accent-amber/40" : "card-tone-blue"
      )}
      style={{ animationDelay: "0.02s" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={cn(
              "h-2 w-2 shrink-0 rounded-full",
              items.length > 0 ? "bg-accent-amber" : "bg-ink-subtle"
            )}
          />
          <h2 className="truncate text-sm font-semibold text-ink sm:text-base">Pending to Confirm</h2>
          <span
            className={cn(
              "shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold",
              items.length > 0
                ? "badge-amber"
                : "border border-subtle bg-canvas text-ink-subtle"
            )}
          >
            {items.length}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {items.length > 1 ? (
            <button
              type="button"
              className="badge-green cursor-pointer rounded-lg px-3 py-1 font-mono text-xs font-semibold transition-opacity hover:opacity-90"
              onClick={() => onConfirmBatch(items)}
            >
              Confirm All ({items.length})
            </button>
          ) : items.length === 0 ? (
            <span className="font-mono text-[11px] text-ink-subtle">No pending transactions</span>
          ) : null}
          {onRefresh ? (
            <button
              type="button"
              title="Sync pending inbox"
              aria-label="Sync pending inbox"
              disabled={refreshing}
              onClick={onRefresh}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-subtle bg-canvas text-ink-secondary transition-colors hover:border-strong hover:text-ink disabled:opacity-50"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
            </button>
          ) : null}
        </div>
      </div>
      {items.length > 0 ? (
        <div className="divide-y divide-subtle/60 overflow-hidden rounded-xl border border-subtle bg-canvas">
          {items.map((item) => {
            const meta = categoryMeta(item.category)
            const timeLabel = formatTimeHm(item.createdAt)
            const isRemote = item.sourceKind === "shortcut" || item.sourceKind === "gmail"
            const ruleTone =
              item.sourceKind === "income-day-salary"
                ? "badge-green"
                : item.sourceKind === "regular-expense"
                  ? "badge-orange"
                  : item.sourceKind === "shortcut"
                    ? "badge-purple"
                    : item.sourceKind === "gmail"
                      ? "badge-cyan"
                      : "badge-blue"
            return (
              <div
                key={item.key}
                onClick={() => onEdit(item)}
                title="Click to review or edit before confirming"
                className="flex cursor-pointer flex-col gap-2.5 p-3 transition-colors hover:bg-elevated/45 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    title={item.category}
                    className={cn("inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", meta.badge)}
                  >
                    <CategoryIcon name={item.category} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-xs font-medium text-ink sm:text-[13px]">{item.description}</span>
                      <span className={cn("shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold", ruleTone)}>
                        {item.ruleBadge}
                      </span>
                      {item.checkStatus === "matched" ? (
                        <span
                          title="Cross-checked with Gmail"
                          className="badge-emerald shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold"
                        >
                          ✓ Checked
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-ink-subtle">
                      <span className="tabular-nums">{item.date}</span>
                      {timeLabel ? (
                        <>
                          <span>·</span>
                          <span className="tabular-nums">{timeLabel}</span>
                        </>
                      ) : null}
                      <span>·</span>
                      <span>{item.source}</span>
                      <span>·</span>
                      <span>{item.category}</span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center justify-between gap-2.5 sm:justify-end" onClick={(e) => e.stopPropagation()}>
                  <span
                    className={cn(
                      "font-mono text-xs font-semibold whitespace-nowrap tabular-nums",
                      item.amount < 0 ? "text-accent-red" : "text-accent-green"
                    )}
                  >
                    {formatSignedHkdDec(item.amount)}
                  </span>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Confirm ${item.description}`}
                      className="badge-green cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition-opacity hover:opacity-90"
                      onClick={() => onConfirmBatch([item])}
                    >
                      ✓ Confirm
                    </button>
                    <button
                      type="button"
                      title="Edit before confirming"
                      aria-label={`Edit ${item.description}`}
                      className="cursor-pointer rounded-lg border border-subtle bg-surface px-2 py-1 font-mono text-[11px] text-ink-secondary hover:border-strong hover:text-ink"
                      onClick={() => onEdit(item)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      title={isRemote ? "Dismiss" : "Skip this month"}
                      aria-label={`Dismiss ${item.description}`}
                      className="cursor-pointer rounded-lg border border-subtle bg-surface px-2 py-1 font-mono text-[11px] text-ink-subtle hover:border-accent-red/50 hover:text-accent-red"
                      onClick={() => onDismiss(item)}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : null}
    </section>
  )
}
