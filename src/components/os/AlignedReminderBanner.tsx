import { useMemo, useState } from "react"
import { ChevronDown } from "lucide-react"
import { dueCountdownLabel, evaluateCardBorrow } from "@/os/logic.ts"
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
  const [breakdownOpen, setBreakdownOpen] = useState(false)
  const res = os.health
  const isCritical = res.isCritical
  const nextCard = res.nextCard
  const isDashboard = variant === "dashboard"

  const borrowSources = useMemo(() => {
    if (isDashboard) return []
    return os.creditCards
      .map((card) => ({ card, check: evaluateCardBorrow(card, os.transactions, os.todayISO) }))
      .filter(({ check }) => check.canBorrow && check.maxBorrow > 0)
  }, [isDashboard, os.creditCards, os.todayISO, os.transactions])

  const shellCls = isCritical
    ? "bg-accent-red/[0.09] border-accent-red/40 threshold-row-crit"
    : "bg-accent-green/[0.07] border-accent-green/30"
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
                <span className="font-mono text-[11px] font-medium text-ink-soft">{statusDetail}</span>
              ) : null}
              <span className="font-mono text-[10px] tracking-wider text-ink-subtle uppercase">· Next Card Due</span>
            </div>
            {nextCard ? (
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="text-sm font-semibold tracking-tight text-ink sm:text-base">{nextCard.name}</span>
                <span className={cn("rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold", statusBadgeCls)}>
                  {dueCountdown}
                </span>
                <span className="font-mono text-[11px] text-ink-secondary">Due {nextCard.dueDate}</span>
              </div>
            ) : (
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="text-sm font-semibold tracking-tight text-ink sm:text-base">All Credit Cards Settled</span>
                <span className="font-mono text-[11px] text-ink-secondary">No statements currently due</span>
              </div>
            )}
          </div>
        </div>
      </div>
      {isDashboard ? null : (
        <>
          <div className="grid grid-cols-2 gap-3 border-t border-subtle/80 pt-3 font-mono tabular-nums sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-subtle/80">
            <div className="sm:pr-4">
              <div className="text-[10px] tracking-wider text-ink-subtle uppercase">Latest Due</div>
              <div className={cn("mt-0.5 text-sm font-semibold sm:text-[15px]", res.dueAmt > 0 ? "text-accent-red" : "text-accent-green")}>
                {formatHkdInt(res.dueAmt)}
              </div>
              <div className="mt-0.5 truncate text-[10px] text-ink-secondary">
                {nextCard ? `${nextCard.name} · ${nextCard.dueDate}` : "No upcoming due"}
              </div>
            </div>
            <div className="sm:px-4">
              <div className="text-[10px] tracking-wider text-ink-subtle uppercase">Total Due</div>
              <div className={cn("mt-0.5 text-sm font-semibold sm:text-[15px]", res.totalUnpaidDue > 0 ? "text-accent-red" : "text-accent-green")}>{formatHkdInt(res.totalUnpaidDue)}</div>
              <div className="mt-0.5 truncate text-[10px] text-ink-secondary">
                {res.unpaidCards.length} {res.unpaidCards.length === 1 ? "unpaid card" : "unpaid cards"}
              </div>
            </div>
            <div className="col-span-2 border-t border-subtle/60 pt-2.5 sm:col-span-1 sm:border-t-0 sm:pt-0 sm:pl-4">
              <button
                type="button"
                aria-expanded={breakdownOpen}
                aria-controls="max-possible-cash-breakdown"
                title={cashSubTitle}
                onClick={() => setBreakdownOpen((v) => !v)}
                className="group block w-full cursor-pointer rounded-lg text-left transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-accent-green"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] tracking-wider text-ink-subtle uppercase">Max Possible Cash</span>
                  <span className="inline-flex items-center gap-0.5 text-[10px] text-ink-subtle transition-colors group-hover:text-ink">
                    <span>{breakdownOpen ? "Hide" : "Breakdown"}</span>
                    <ChevronDown className={cn("h-3 w-3 transition-transform duration-200", breakdownOpen && "rotate-180")} />
                  </span>
                </div>
                <div className="mt-0.5 text-sm font-semibold text-accent-green sm:text-[15px]">{formatHkdInt(res.effectiveCash)}</div>
                <div className="mt-0.5 truncate text-[10px] text-ink-secondary">{cashSub}</div>
              </button>
            </div>
          </div>

          {breakdownOpen ? (
            <div
              id="max-possible-cash-breakdown"
              className="grid grid-cols-1 gap-3 rounded-lg border border-subtle/70 bg-canvas/55 p-3 font-mono text-[11px] tabular-nums sm:grid-cols-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 border-b border-subtle/60 pb-1">
                  <span className="text-[10px] tracking-wider text-ink-subtle uppercase">Cash Pools</span>
                  <span className="font-semibold text-ink">{formatHkdInt(res.totalCash)}</span>
                </div>
                <div className="space-y-1">
                  {os.cashAccounts.map((acc) => (
                    <div key={acc.id} className="flex items-center justify-between gap-2 text-[10px] text-ink-secondary">
                      <span className="truncate">{acc.name}</span>
                      <span className="shrink-0 text-ink-soft">{formatHkdInt(acc.balance)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 border-t border-subtle/60 pt-2.5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
                <div className="flex items-center justify-between gap-2 border-b border-subtle/60 pb-1">
                  <span className="text-[10px] tracking-wider text-ink-subtle uppercase">Expected Income</span>
                  <span className={cn("font-semibold", res.expectedIncome > 0 ? "text-accent-green" : "text-ink-subtle")}>
                    {res.expectedIncome > 0 ? `+${formatHkdInt(res.expectedIncome)}` : formatHkdInt(0)}
                  </span>
                </div>
                <div className="text-[10px] text-ink-secondary">
                  {res.expectedIncome > 0 && nextCard
                    ? `Estimated salary before ${nextCard.dueDate}`
                    : nextCard
                      ? `No income expected before ${nextCard.dueDate}`
                      : "No upcoming card due"}
                </div>
              </div>

              <div className="space-y-1.5 border-t border-subtle/60 pt-2.5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
                <div className="flex items-center justify-between gap-2 border-b border-subtle/60 pb-1">
                  <span className="text-[10px] tracking-wider text-ink-subtle uppercase">Available Borrow</span>
                  <span className={cn("font-semibold", res.availableBorrow > 0 ? "text-accent-blue" : "text-ink-subtle")}>
                    {res.availableBorrow > 0 ? `+${formatHkdInt(res.availableBorrow)}` : formatHkdInt(0)}
                  </span>
                </div>
                {borrowSources.length > 0 ? (
                  <div className="space-y-1">
                    {borrowSources.map(({ card, check }) => (
                      <div key={card.id} className="flex items-center justify-between gap-2 text-[10px] text-ink-secondary">
                        <span className="truncate">{card.name}</span>
                        <span className="shrink-0 text-accent-blue">+{formatHkdInt(check.maxBorrow)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[10px] text-ink-secondary">No cards available to borrow</div>
                )}
              </div>
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}
