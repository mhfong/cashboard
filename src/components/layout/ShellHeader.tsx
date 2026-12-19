import { Eye, EyeClosed, Search } from "lucide-react"
import { Link, useLocation } from "react-router"
import { BrandMark, GradientAvatar } from "@/os/BrandMark.tsx"
import { HeaderUndoButton } from "@/components/layout/HeaderUndoButton.tsx"
import { PAGE_TITLES } from "@/components/layout/nav.ts"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

export function ShellHeader({
  onMenu,
  onOpenCommand,
}: {
  onMenu: () => void
  onOpenCommand?: () => void
}) {
  const location = useLocation()
  const {
    health,
    hideAmounts,
    toggleHideAmounts,
    initials,
    canUndo,
    lastUndoLabel,
    undoLast,
    supabaseEnabled,
  } = useOs()
  const title = PAGE_TITLES[location.pathname] ?? "Dashboard"
  const isCritical = health.isCritical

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
        <Link to="/dashboard" className="brand-gradient-ring h-7 w-7 shrink-0 rounded-[8px] lg:hidden" aria-label="CashBoard Home">
          <div className="h-full w-full overflow-hidden rounded-[6.5px]">
            <BrandMark />
          </div>
        </Link>
        <h1 className="truncate bg-gradient-to-r from-white via-[#f1f5f9] to-[#cbd5e1] bg-clip-text text-sm font-semibold tracking-tight text-transparent sm:text-[15px]">{title}</h1>
        <div
          title={health.statusLabel}
          className={cn(
            "hidden shrink-0 items-center gap-2 rounded-full px-2.5 py-1 font-mono text-[11px] font-medium sm:inline-flex",
            isCritical ? "badge-red" : "badge-green"
          )}
        >
          <span className="relative flex h-2 w-2">
            {isCritical ? (
              <span className="risk-ping absolute inline-flex h-full w-full rounded-full bg-accent-red opacity-75" />
            ) : null}
            <span className={cn("relative inline-flex h-2 w-2 rounded-full", isCritical ? "bg-accent-red" : "bg-accent-green")} />
          </span>
          <span>{isCritical ? "CRITICAL" : "HEALTHY"}</span>
        </div>
      </div>
      <div className="flex items-center gap-2 sm:gap-2.5">
        <div
          aria-hidden="true"
          className="hidden items-center gap-1.5 rounded-full border border-subtle/80 bg-canvas/75 px-2.5 py-1 font-mono text-[10px] tracking-wider text-[#94a3b8] uppercase lg:inline-flex"
        >
          <span className={cn("h-1.5 w-1.5 rounded-full", supabaseEnabled ? "bg-accent-green shadow-[0_0_8px_#68d391]" : "bg-accent-cyan shadow-[0_0_8px_#56d4c8]")} />
          <span>HKT · {supabaseEnabled ? "SYNCED" : "LOCAL"}</span>
        </div>
        {onOpenCommand ? (
          <button
            type="button"
            aria-label="Open Command Palette"
            title="Command Palette (⌘K / Ctrl+K)"
            onClick={onOpenCommand}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-subtle bg-gradient-to-b from-[#232836] to-[#181b25] px-2 text-[#94a3b8] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors hover:border-strong hover:text-white sm:px-2.5"
          >
            <Search className="h-3.5 w-3.5 text-accent-orange" />
            <span className="hidden text-[11px] text-[#94a3b8] md:inline">Quick Jump</span>
            <kbd className="hidden rounded border border-subtle/90 bg-canvas/90 px-1 py-0.2 font-mono text-[10px] text-[#cbd5e1] sm:inline">
              ⌘K
            </kbd>
          </button>
        ) : null}
        <button
          type="button"
          aria-label={hideAmounts ? "Show $ values" : "Hide $ values"}
          aria-pressed={hideAmounts}
          title={hideAmounts ? "Show all $ amounts" : "Hide all $ amounts"}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-subtle bg-surface text-[#94a3b8] transition-colors hover:border-strong hover:bg-elevated hover:text-white"
          onClick={toggleHideAmounts}
        >
          {hideAmounts ? <EyeClosed className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
        <HeaderUndoButton canUndo={canUndo} label={lastUndoLabel} onUndo={undoLast} />
        <Link to="/settings" className="cursor-pointer" title="Account & Settings">
          <GradientAvatar initials={initials} sizeClass="h-8 w-8" textClass="text-[11px]" />
        </Link>
      </div>
    </header>
  )
}
