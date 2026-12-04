import { CategoryIcon } from "@/os/BrandMark.tsx"
import { formatSignedHkdDec } from "@/os/format.ts"
import { categoryMeta } from "@/os/logic.ts"
import type { PendingConfirmation } from "@/os/pending-confirmations.ts"
import { cn } from "@/lib/utils.ts"

export function PendingConfirmationsCard({
  items,
  onConfirmBatch,
  onEdit,
  onDismiss,
}: {
  items: readonly PendingConfirmation[]
  onConfirmBatch: (items: readonly PendingConfirmation[]) => void
  onEdit: (item: PendingConfirmation) => void
  onDismiss: (item: PendingConfirmation) => void
}) {
  return (
    <section
      id="pending-confirm-section"
      aria-label="Pending to Confirm"
      className={cn(
        "init-reveal saas-card space-y-3 p-4 sm:p-5",
        items.length > 0 && "border-accent-amber/40"
      )}
      style={{ animationDelay: "0.02s" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={cn(
              "h-2 w-2 shrink-0 rounded-full",
              items.length > 0 ? "bg-accent-amber" : "bg-[#64748b]"
            )}
          />
          <h2 className="truncate text-sm font-semibold text-white sm:text-base">Pending to Confirm</h2>
          <span
            className={cn(
              "shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold",
              items.length > 0
                ? "badge-amber"
                : "border border-subtle bg-canvas text-[#64748b]"
            )}
          >
            {items.length}
          </span>
        </div>
        {items.length > 1 ? (
          <button
            type="button"
            className="badge-green cursor-pointer rounded-lg px-3 py-1 font-mono text-xs font-semibold transition-opacity hover:opacity-90"
            onClick={() => onConfirmBatch(items)}
          >
            Confirm All ({items.length})
          </button>
        ) : items.length === 0 ? (
          <span className="font-mono text-[11px] text-[#64748b]">No pending transactions</span>
        ) : null}
      </div>
      {items.length > 0 ? (
        <div className="divide-y divide-subtle/60 overflow-hidden rounded-xl border border-subtle bg-canvas">
          {items.map((item) => {
            const meta = categoryMeta(item.category)
            const ruleTone =
              item.sourceKind === "income-day-salary"
                ? "badge-green"
                : item.sourceKind === "income-day-home"
                  ? "badge-orange"
                  : item.sourceKind === "shortcut"
                    ? "badge-purple"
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
                      <span className="truncate text-xs font-medium text-white sm:text-[13px]">{item.description}</span>
                      <span className={cn("shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold", ruleTone)}>
                        {item.ruleBadge}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[#64748b]">
                      <span className="tabular-nums">{item.date}</span>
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
                      className="cursor-pointer rounded-lg border border-subtle bg-surface px-2 py-1 font-mono text-[11px] text-[#94a3b8] hover:border-strong hover:text-white"
                      onClick={() => onEdit(item)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      title="Skip this month"
                      aria-label={`Dismiss ${item.description}`}
                      className="cursor-pointer rounded-lg border border-subtle bg-surface px-2 py-1 font-mono text-[11px] text-[#64748b] hover:border-accent-red/50 hover:text-accent-red"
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
