import { Eye, EyeOff } from "lucide-react"
import { Link, useLocation } from "react-router"
import { BrandMark, GradientAvatar } from "@/os/BrandMark.tsx"
import { HeaderUndoButton } from "@/components/layout/HeaderUndoButton.tsx"
import { CycleToggle } from "@/components/os/CycleToggle.tsx"
import { PAGE_TITLES } from "@/components/layout/nav.ts"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

export function ShellHeader({ onMenu }: { onMenu: () => void }) {
  const location = useLocation()
  const {
    health,
    timeframe,
    setTimeframe,
    hideAmounts,
    toggleHideAmounts,
    initials,
    canUndo,
    lastUndoLabel,
    undoLast,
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
        <div
          title={health.statusLabel}
          className={cn(
            "hidden shrink-0 items-center gap-2 rounded-full px-2.5 py-1 font-mono text-[11px] font-medium sm:inline-flex",
            isCritical ? "badge-red" : "badge-green"
          )}
        >
          <span className="relative flex h-2 w-2">
            <span className={cn("risk-ping absolute inline-flex h-full w-full rounded-full opacity-75", isCritical ? "bg-accent-red" : "bg-accent-green")} />
            <span className={cn("relative inline-flex h-2 w-2 rounded-full", isCritical ? "bg-accent-red" : "bg-accent-green")} />
          </span>
          <span>{isCritical ? "CRITICAL" : "HEALTHY"}</span>
        </div>
      </div>
      <div className="flex items-center gap-2 sm:gap-2.5">
        {onDashboard ? (
          <CycleToggle
            value={timeframe}
            options={[
              { value: "1M", label: "1M" },
              { value: "6M", label: "6M" },
              { value: "1Y", label: "1Y" },
              { value: "ALL", label: "ALL" },
            ]}
            ariaLabel="Dashboard timeframe"
            className="hidden bg-surface font-mono xl:inline-flex"
            onChange={setTimeframe}
          />
        ) : null}
        <button
          type="button"
          aria-label={hideAmounts ? "Show $ values" : "Hide $ values"}
          aria-pressed={hideAmounts}
          title={hideAmounts ? "Show all $ amounts" : "Hide all $ amounts"}
          className={cn(
            "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors",
            hideAmounts
              ? "border-accent-amber/45 bg-accent-amber/12 text-accent-amber hover:bg-accent-amber/20"
              : "border-subtle bg-surface text-[#94a3b8] hover:border-strong hover:bg-elevated hover:text-white"
          )}
          onClick={toggleHideAmounts}
        >
          {hideAmounts ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
        <HeaderUndoButton canUndo={canUndo} label={lastUndoLabel} onUndo={undoLast} />
        <Link to="/settings" className="cursor-pointer" title="Account & Settings">
          <GradientAvatar initials={initials} sizeClass="h-8 w-8" textClass="text-[11px]" />
        </Link>
      </div>
    </header>
  )
}
