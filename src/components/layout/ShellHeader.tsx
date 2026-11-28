import { Link, useLocation } from "react-router"
import { BrandMark, GradientAvatar } from "@/os/BrandMark.tsx"
import { PAGE_TITLES } from "@/components/layout/nav.ts"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

const TIMEFRAMES = ["1M", "6M", "1Y", "ALL"] as const

export function ShellHeader({ onMenu }: { onMenu: () => void }) {
  const location = useLocation()
  const {
    health,
    toggleHealth,
    layoutLocked,
    toggleLayoutLock,
    timeframe,
    setTimeframe,
    setPaletteOpen,
    initials,
  } = useOs()
  const title = PAGE_TITLES[location.pathname] ?? "Dashboard"
  const isCritical = health.isCritical
  const onDashboard = location.pathname === "/dashboard"

  return (
    <header className="glass-header sticky top-0 z-30 flex h-[62px] items-center justify-between gap-3 px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          className="cursor-pointer rounded-lg border border-subtle bg-surface p-2 text-[#94a3b8] hover:text-white lg:hidden"
          aria-label="Open Navigation Drawer"
          onClick={onMenu}
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <Link to="/dashboard" className="h-7 w-7 shrink-0 overflow-hidden rounded-md lg:hidden" aria-label="CashBoard Home">
          <BrandMark />
        </Link>
        <h1 className="truncate text-sm font-semibold tracking-tight text-white sm:text-[15px]">{title}</h1>
        <button
          type="button"
          title="Click to toggle Healthy / At Risk state"
          className={cn(
            "hidden shrink-0 cursor-pointer items-center gap-2 rounded-full px-2.5 py-1 font-mono text-[11px] font-medium transition-colors sm:inline-flex",
            isCritical ? "badge-red" : "badge-green"
          )}
          onClick={toggleHealth}
        >
          <span className="relative flex h-2 w-2">
            <span className={cn("risk-ping absolute inline-flex h-full w-full rounded-full opacity-75", isCritical ? "bg-accent-red" : "bg-accent-green")} />
            <span className={cn("relative inline-flex h-2 w-2 rounded-full", isCritical ? "bg-accent-red" : "bg-accent-green")} />
          </span>
          <span>{isCritical ? "Critical" : "Normal"}</span>
        </button>
      </div>
      <div className="flex items-center gap-2 sm:gap-2.5">
        {onDashboard ? (
          <div className="hidden items-center rounded-lg border border-subtle bg-surface p-0.5 font-mono text-xs xl:flex">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                className={cn(
                  "cursor-pointer rounded-md px-2.5 py-1",
                  timeframe === tf ? "bg-elevated font-semibold text-white" : "text-[#64748b] hover:text-white"
                )}
                onClick={() => setTimeframe(tf)}
              >
                {tf}
              </button>
            ))}
          </div>
        ) : null}
        <button
          type="button"
          className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-subtle bg-surface px-2.5 py-1.5 text-xs text-[#94a3b8] transition-colors hover:border-strong hover:bg-elevated sm:w-40"
          onClick={() => setPaletteOpen(true)}
        >
          <span className="flex items-center gap-1.5 truncate">
            <svg className="h-3.5 w-3.5 shrink-0 text-[#64748b]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <span className="hidden truncate sm:inline">Search...</span>
          </span>
          <kbd className="rounded border border-subtle bg-chrome px-1.5 py-0.5 font-mono text-[10px] text-[#94a3b8]">⌘K</kbd>
        </button>
        {onDashboard ? (
          <button
            type="button"
            aria-pressed={layoutLocked}
            aria-label={layoutLocked ? "Unlock dashboard layout" : "Lock dashboard layout"}
            title={layoutLocked ? "Unlock dashboard cards to enable drag-and-drop repositioning" : "Lock dashboard layout to prevent accidental drag-and-drop"}
            className={cn(
              "inline-flex cursor-pointer items-center justify-center rounded-lg p-1.5 text-xs transition-colors",
              layoutLocked ? "badge-amber hover:opacity-90" : "border border-subtle bg-surface text-[#94a3b8] hover:border-strong hover:bg-elevated hover:text-white"
            )}
            onClick={toggleLayoutLock}
          >
            <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              {layoutLocked ? <path d="M7 11V7a5 5 0 0 1 10 0v4" /> : <path d="M7 11V7a5 5 0 0 1 9.9-1" />}
            </svg>
          </button>
        ) : null}
        <Link to="/settings" className="cursor-pointer" title="Account & Settings">
          <GradientAvatar initials={initials} sizeClass="h-8 w-8" textClass="text-[11px]" />
        </Link>
      </div>
    </header>
  )
}
