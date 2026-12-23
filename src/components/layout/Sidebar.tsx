import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import { createPortal } from "react-dom"
import { NavLink } from "react-router"
import { BrandMark, CategoryIcon, GradientAvatar } from "@/os/BrandMark.tsx"
import { formatHkdInt } from "@/os/format.ts"
import { cn } from "@/lib/utils.ts"
import { NAV_ITEMS, NAV_TONE_VARS, TONE_CLASS } from "@/components/layout/nav.ts"
import { useOs } from "@/os/store.tsx"

function NavGlyph({ to }: { to: string }) {
  if (to === "/dashboard") {
    return (
      <svg className="h-4 w-4 text-accent-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
        <path d="M22 12A10 10 0 0 0 12 2v10z" />
      </svg>
    )
  }
  if (to === "/transactions") {
    return (
      <svg className="h-4 w-4 text-accent-blue" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
      </svg>
    )
  }
  if (to === "/billing") return <CategoryIcon name="Credit Payment" className="h-4 w-4 text-accent-amber" />
  if (to === "/investment") return <CategoryIcon name="Investment" className="h-4 w-4 text-accent-green" />
  return (
    <svg className="h-4 w-4 text-ink-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  )
}

export function Sidebar({
  onNavigate,
  onLogout,
  expanded = false,
  onToggleExpand,
  className,
  style,
}: {
  onNavigate?: () => void
  onLogout?: () => void
  expanded?: boolean
  onToggleExpand?: () => void
  className?: string
  style?: CSSProperties
}) {
  const { kpis, displayName, initials, supabaseEnabled, pendingConfirmations } = useOs()
  const pendingCount = pendingConfirmations.length
  const [mixHover, setMixHover] = useState(false)
  const [mixPos, setMixPos] = useState<{ left: number; bottom: number } | null>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const updateMixPos = useCallback(() => {
    const el = barRef.current
    if (!el) return
    const vw = window.innerWidth || 1024
    const vh = window.innerHeight || 768
    const rect = el.getBoundingClientRect()
    const hasRect = rect.width > 0 || rect.height > 0
    const left = hasRect ? Math.min(Math.max(12, rect.left), Math.max(12, vw - 228)) : 12
    const bottom = hasRect ? Math.max(12, vh - rect.top + 8) : 12
    setMixPos({ left, bottom })
  }, [])
  useLayoutEffect(() => {
    if (!mixHover) return
    updateMixPos()
    const raf = window.requestAnimationFrame(updateMixPos)
    window.addEventListener("scroll", updateMixPos, true)
    window.addEventListener("resize", updateMixPos)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener("scroll", updateMixPos, true)
      window.removeEventListener("resize", updateMixPos)
    }
  }, [mixHover, updateMixPos])

  return (
    <aside
      data-sidebar-expanded={expanded ? "true" : "false"}
      style={style}
      className={cn(
        "premium-sidebar fixed top-0 left-0 z-50 flex h-screen w-[240px] shrink-0 flex-col justify-between border-r border-subtle/80 transition-[width,transform] duration-200 lg:sticky lg:top-0 lg:self-start lg:translate-x-0 lg:overflow-y-auto",
        expanded ? "lg:w-[240px]" : "lg:w-[68px]",
        className
      )}
    >
      <div>
        <div
          className={cn(
            "flex items-center justify-between gap-2 border-b border-subtle/80 p-4",
            !expanded && "lg:flex-col lg:px-2 lg:py-3"
          )}
        >
          <NavLink
            to="/dashboard"
            onClick={onNavigate}
            title={!expanded ? "CashBoard" : undefined}
            className="flex min-w-0 items-center gap-2.5"
          >
            <div className="brand-gradient-ring h-8 w-8 shrink-0 rounded-[9px]">
              <div className="h-full w-full overflow-hidden rounded-[7.5px]">
                <BrandMark />
              </div>
            </div>
            <div className={cn("min-w-0", !expanded && "lg:sr-only")}>
              <div className="flex items-center gap-1.5">
                <span className="brand-wordmark text-[15px] font-semibold tracking-tight">CashBoard</span>
              </div>
              <div className="font-mono text-[10px] tracking-wider text-ink-muted uppercase">Personal Finance OS</div>
            </div>
          </NavLink>
          {onToggleExpand ? (
            <button
              type="button"
              aria-label={expanded ? "Minimize sidebar" : "Expand sidebar"}
              aria-expanded={expanded}
              title={expanded ? "Minimize sidebar" : "Expand sidebar"}
              onClick={onToggleExpand}
              className="hidden h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-subtle bg-surface text-ink-secondary transition-colors hover:border-strong hover:bg-elevated hover:text-ink lg:inline-flex"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {expanded ? (
                  <>
                    <polyline points="11 17 6 12 11 7" />
                    <polyline points="18 17 13 12 18 7" />
                  </>
                ) : (
                  <>
                    <polyline points="13 17 18 12 13 7" />
                    <polyline points="6 17 11 12 6 7" />
                  </>
                )}
              </svg>
            </button>
          ) : null}
        </div>
        <nav
          className={cn("space-y-1 p-3 text-[13px] font-medium", !expanded && "lg:px-2")}
          aria-label="Main Navigation"
        >
          <div className={cn("px-2.5 py-1 font-mono text-[10px] tracking-wider text-ink-subtle uppercase", !expanded && "lg:sr-only")}>
            Navigation
          </div>
          {NAV_ITEMS.map((item) => {
            const bgCls = TONE_CLASS[item.tone].split(" ")[1]
            const badgeCount = item.to === "/transactions" ? pendingCount : 0
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                style={NAV_TONE_VARS[item.tone]}
                title={
                  !expanded
                    ? badgeCount > 0
                      ? `${item.label} (${badgeCount} pending)`
                      : item.label
                    : undefined
                }
                className={({ isActive }) =>
                  cn(
                    "nav-item-link relative flex items-center rounded-lg border border-transparent px-2.5 py-2 text-ink-secondary hover:text-ink",
                    !expanded && "lg:justify-center lg:px-0",
                    isActive && "nav-item-active text-ink"
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        "absolute top-2 bottom-2 left-0 w-[3px] rounded-r shadow-[0_0_10px_var(--nav-bar)]",
                        bgCls,
                        !isActive && "hidden"
                      )}
                    />
                    <span className="flex min-w-0 flex-1 items-center gap-2.5 lg:flex-initial">
                      <NavGlyph to={item.to} />
                      <span className={cn(!expanded && "lg:sr-only")}>{item.label}</span>
                    </span>
                    {badgeCount > 0 ? (
                      <span
                        data-testid="sidebar-pending-badge"
                        aria-hidden="true"
                        className={cn(
                          "ml-auto flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-accent-red px-1 font-mono text-[9px] font-bold leading-none text-white tabular-nums",
                          !expanded && "lg:absolute lg:top-1 lg:right-1.5 lg:ml-0 lg:border lg:border-chrome"
                        )}
                      >
                        {badgeCount > 99 ? "99+" : badgeCount}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>
      </div>
      <div className={cn("sovereign-divider space-y-3 border-t border-subtle/80 p-3.5", !expanded && "lg:px-2 lg:py-3")}>
        <div
          className={cn(
            "premium-well space-y-2 rounded-xl border border-subtle/90 p-2.5 transition-colors hover:border-strong",
            !expanded && "lg:space-y-0 lg:p-2"
          )}
          style={{ ["--well-glow" as string]: "rgba(104, 211, 145, 0.1)" }}
          aria-label="Net Balance mix"
          title={!expanded ? `Net Balance: ${formatHkdInt(kpis.netBalance)}` : undefined}
        >
          <div className={cn("flex items-center justify-between gap-2 text-[11px]", !expanded && "lg:sr-only")}>
            <span className="font-medium text-ink-secondary">Net Balance</span>
            <span className="font-mono font-semibold tabular-nums text-ink">
              {formatHkdInt(kpis.netBalance)}
            </span>
          </div>
          <div
            ref={barRef}
            data-testid="net-balance-bar"
            tabIndex={0}
            className="flex h-1.5 w-full cursor-pointer gap-0.5 overflow-hidden rounded-full bg-chrome focus:outline-none"
            onMouseEnter={() => setMixHover(true)}
            onMouseLeave={() => setMixHover(false)}
            onFocus={() => setMixHover(true)}
            onBlur={() => setMixHover(false)}
          >
            {kpis.totalCash > 0 ? (
              <div
                title={`Cash: ${formatHkdInt(kpis.totalCash)}`}
                className="h-full min-w-0 bg-gradient-to-r from-[#45b876] to-[#68d391]"
                style={{ flexGrow: kpis.totalCash, flexBasis: 0 }}
              />
            ) : null}
            {kpis.investmentBalance > 0 ? (
              <div
                title={`Investment: ${formatHkdInt(kpis.investmentBalance)}`}
                className="h-full min-w-0 bg-gradient-to-r from-[#56d4c8] to-[#76b9f0]"
                style={{ flexGrow: kpis.investmentBalance, flexBasis: 0 }}
              />
            ) : null}
            {kpis.monthlyLoan > 0 ? (
              <div
                title={`Loan: ${formatHkdInt(kpis.monthlyLoan)}`}
                className="h-full min-w-0 bg-gradient-to-r from-[#e59960] to-[#f07178]"
                style={{ flexGrow: kpis.monthlyLoan, flexBasis: 0 }}
              />
            ) : null}
          </div>
          {mixHover && typeof document !== "undefined"
            ? createPortal(
                <div
                  role="tooltip"
                  style={mixPos ? { left: mixPos.left, bottom: mixPos.bottom, width: 216 } : { width: 216 }}
                  className="pointer-events-none fixed z-[60] rounded-xl border border-strong bg-surface p-2.5 shadow-2xl"
                >
                  <div className="space-y-1 font-mono text-[11px] tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-ink-soft">
                        <span className="h-1.5 w-1.5 rounded-full bg-accent-green" />
                        Cash
                      </span>
                      <span className="font-semibold text-ink">{formatHkdInt(kpis.totalCash)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-ink-soft">
                        <span className="h-1.5 w-1.5 rounded-full bg-accent-blue" />
                        Investment
                      </span>
                      <span className="font-semibold text-ink">{formatHkdInt(kpis.investmentBalance)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-ink-soft">
                        <span className="h-1.5 w-1.5 rounded-full bg-accent-orange" />
                        Loan
                      </span>
                      <span className="font-semibold text-ink">{formatHkdInt(kpis.monthlyLoan)}</span>
                    </div>
                  </div>
                </div>,
                document.body
              )
            : null}
          <div className={cn("flex items-center justify-between font-mono text-[10px] text-ink-subtle", !expanded && "lg:sr-only")}>
            <span className="flex items-center gap-1" title={`Cash: ${formatHkdInt(kpis.totalCash)}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-accent-green" />
              Cash
            </span>
            <span className="flex items-center gap-1" title={`Investment: ${formatHkdInt(kpis.investmentBalance)}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-accent-blue" />
              Investment
            </span>
            <span className="flex items-center gap-1" title={`Loan: ${formatHkdInt(kpis.monthlyLoan)}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-accent-orange" />
              Loan
            </span>
          </div>
        </div>
        <div className={cn("flex items-center justify-between gap-2 px-1", !expanded && "lg:flex-col lg:px-0")}>
          <NavLink
            to="/settings"
            onClick={onNavigate}
            title={!expanded ? displayName : undefined}
            className="group flex min-w-0 items-center gap-2.5"
          >
            <GradientAvatar initials={initials} />
            <div className={cn("min-w-0 leading-tight", !expanded && "lg:sr-only")}>
              <div className="truncate text-xs font-semibold text-ink transition-colors group-hover:text-accent-orange">{displayName}</div>
              <div className="truncate font-mono text-[10px] text-ink-subtle">{supabaseEnabled ? "Signed in" : "Preview"}</div>
            </div>
          </NavLink>
          <button
            type="button"
            title="Log out to /login"
            aria-label="Log out"
            className={cn(
              "shrink-0 cursor-pointer rounded-lg border border-subtle bg-surface px-2 py-1 font-mono text-[11px] text-ink-secondary transition-colors hover:border-strong hover:bg-elevated hover:text-accent-red",
              !expanded && "lg:flex lg:h-8 lg:w-8 lg:items-center lg:justify-center lg:p-0"
            )}
            onClick={onLogout}
          >
            <svg
              className={cn("hidden h-3.5 w-3.5", !expanded && "lg:block")}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span className={cn(!expanded && "lg:sr-only")}>Log out</span>
          </button>
        </div>
      </div>
    </aside>
  )
}
