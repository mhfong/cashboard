import { dueCountdownLabel } from "@/os/logic.ts"
import { formatHkdInt } from "@/os/format.ts"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

export function AlignedReminderBanner({
  variant,
  animationDelay,
}: {
  variant: "dashboard" | "billing"
  animationDelay: string
}) {
  const os = useOs()
  const res = os.health
  const isCritical = res.isCritical
  const nextCard = res.nextCard
  const isDashboard = variant === "dashboard"

  const shellCls = isCritical
    ? "bg-gradient-to-r from-[#f07178]/[0.18] via-[#e59960]/[0.07] to-[#1a1d26]/95 border-[#f07178]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_28px_-12px_rgba(240,113,120,0.38)] threshold-row-crit"
    : "bg-gradient-to-r from-[#68d391]/[0.14] via-[#56d4c8]/[0.06] to-[#1a1d26]/95 border-[#68d391]/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_10px_28px_-12px_rgba(104,211,145,0.28)]"
  const iconCls = isCritical ? "badge-red" : "badge-green"
  const statusBadgeCls = isCritical ? "badge-red" : "badge-green"
  const statusDetail = res.statusLabel.split("·")[1]?.trim() ?? ""
  const dueCountdown = nextCard
    ? dueCountdownLabel(res.daysToDue ?? 0)
    : "All Settled"
  const cashSub = `Cash: ${formatHkdInt(res.totalCash)}`
  const cashSubTitle = `Cash ${formatHkdInt(res.totalCash)} + Income ${formatHkdInt(res.expectedIncome)} + Borrow ${formatHkdInt(res.availableBorrow)}`

  return (
    <section
      id={isDashboard ? "health-banner-card" : "billing-due-reminder"}
      className={cn(
        "init-reveal rounded-xl border p-4 transition-colors duration-300 sm:p-5",
        !isDashboard && "space-y-3.5",
        shellCls
      )}
      style={{ animationDelay }}
    >
      <div className="flex flex-col justify-between gap-3.5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-3.5">
          <div
            id={isDashboard ? "health-icon-box" : "billing-reminder-icon-box"}
            title={res.statusLabel}
            className={cn(
              "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
              iconCls
            )}
          >
            {isCritical ? (
              <span className="risk-ping absolute inset-0 rounded-xl border border-accent-red" />
            ) : null}
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              {isCritical ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              )}
            </svg>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "rounded-md px-2.5 py-0.5 font-mono text-xs font-bold tracking-widest uppercase sm:text-[13px]",
                  statusBadgeCls
                )}
              >
                {isCritical ? "CRITICAL" : "HEALTHY"}
              </span>
              {statusDetail ? (
                <span className="font-mono text-[11px] font-medium text-[#cbd5e1]">{statusDetail}</span>
              ) : null}
              <span className="font-mono text-[10px] tracking-wider text-[#64748b] uppercase">· Next Card Due</span>
            </div>
            {nextCard ? (
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="text-sm font-semibold tracking-tight text-white sm:text-base">{nextCard.name}</span>
                <span className={cn("rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold", statusBadgeCls)}>
                  {dueCountdown}
                </span>
                <span className="font-mono text-[11px] text-[#94a3b8]">Due {nextCard.dueDate}</span>
              </div>
            ) : (
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="text-sm font-semibold tracking-tight text-white sm:text-base">All Credit Cards Settled</span>
                <span className="font-mono text-[11px] text-[#94a3b8]">No statements currently due</span>
              </div>
            )}
          </div>
        </div>
      </div>
      {isDashboard ? null : (
        <div className="grid grid-cols-2 gap-3 border-t border-white/[0.07] pt-3 font-mono tabular-nums sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-subtle/80">
          <div className="sm:pr-4">
            <div className="text-[10px] tracking-wider text-[#64748b] uppercase">Latest Due</div>
            <div className={cn("mt-0.5 text-sm font-semibold sm:text-[15px]", res.dueAmt > 0 ? "text-accent-red" : "text-accent-green")}>
              {formatHkdInt(res.dueAmt)}
            </div>
            <div className="mt-0.5 truncate text-[10px] text-[#94a3b8]">
              {nextCard ? `${nextCard.name} · ${nextCard.dueDate}` : "No upcoming due"}
            </div>
          </div>
          <div className="sm:px-4">
            <div className="text-[10px] tracking-wider text-[#64748b] uppercase">Total Due</div>
            <div className={cn("mt-0.5 text-sm font-semibold sm:text-[15px]", res.totalUnpaidDue > 0 ? "text-accent-red" : "text-accent-green")}>{formatHkdInt(res.totalUnpaidDue)}</div>
            <div className="mt-0.5 truncate text-[10px] text-[#94a3b8]">
              {res.unpaidCards.length} {res.unpaidCards.length === 1 ? "unpaid card" : "unpaid cards"}
            </div>
          </div>
          <div className="col-span-2 border-t border-subtle/60 pt-2.5 sm:col-span-1 sm:border-t-0 sm:pt-0 sm:pl-4">
            <div className="text-[10px] tracking-wider text-[#64748b] uppercase">Max Possible Cash</div>
            <div className="mt-0.5 text-sm font-semibold text-accent-green sm:text-[15px]">{formatHkdInt(res.effectiveCash)}</div>
            <div title={cashSubTitle} className="mt-0.5 truncate text-[10px] text-[#94a3b8]">{cashSub}</div>
          </div>
        </div>
      )}
    </section>
  )
}
