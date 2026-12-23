import { Eye, EyeClosed, Moon, Sun } from "lucide-react"
import { Link, useLocation } from "react-router"
import { BrandMark, GradientAvatar, SovereignCrest } from "@/os/BrandMark.tsx"
import { HeaderRedoButton, HeaderUndoButton } from "@/components/layout/HeaderUndoButton.tsx"
import { PAGE_TITLES } from "@/components/layout/nav.ts"
import { useAppearance } from "@/os/appearance.ts"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

export function ShellHeader({ onMenu }: { onMenu: () => void }) {
  const location = useLocation()
  const { mode, toggleColorMode } = useAppearance()
  const {
    health,
    hideAmounts,
    toggleHideAmounts,
    initials,
    canUndo,
    lastUndoLabel,
    undoLast,
    canRedo,
    lastRedoLabel,
    redoLast,
    supabaseEnabled,
  } = useOs()
  const title = PAGE_TITLES[location.pathname] ?? "Dashboard"
  const isCritical = health.isCritical
  const isLight = mode === "light"

  return (
    <header className="glass-header sticky top-0 z-30 flex h-[62px] items-center justify-between gap-3 px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          className="cursor-pointer rounded-lg border border-subtle bg-surface p-2 text-ink-secondary hover:text-ink lg:hidden"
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
        <h1 className="title-metallic truncate text-sm font-semibold tracking-tight sm:text-[15px]">{title}</h1>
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
          className="ice-ribbon-pill hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] tracking-wider text-ink-secondary uppercase lg:inline-flex"
        >
          {isLight ? <SovereignCrest className="h-3 w-3" /> : null}
          <span className={cn("h-1.5 w-1.5 rounded-full", supabaseEnabled ? "bg-accent-green" : "bg-accent-cyan")} />
          <span>HKT · {supabaseEnabled ? "SYNCED" : "LOCAL"}</span>
        </div>
        <button
          type="button"
          aria-label={isLight ? "Switch to Dark theme" : "Switch to Platinum Light theme"}
          aria-pressed={isLight}
          title={isLight ? "Switch to Slate Obsidian (Dark)" : "Switch to Platinum Gold (Light)"}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-subtle bg-surface text-accent-orange transition-colors hover:border-strong hover:bg-elevated hover:text-ink"
          onClick={toggleColorMode}
        >
          {isLight ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
        <button
          type="button"
          aria-label={hideAmounts ? "Show $ values" : "Hide $ values"}
          aria-pressed={hideAmounts}
          title={hideAmounts ? "Show all $ amounts" : "Hide all $ amounts"}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-subtle bg-surface text-ink-secondary transition-colors hover:border-strong hover:bg-elevated hover:text-ink"
          onClick={toggleHideAmounts}
        >
          {hideAmounts ? <EyeClosed className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
        <HeaderUndoButton canUndo={canUndo} label={lastUndoLabel} onUndo={undoLast} />
        <HeaderRedoButton canRedo={canRedo} label={lastRedoLabel} onRedo={redoLast} />
        <Link to="/settings" className="cursor-pointer" title="Account & Settings">
          <GradientAvatar initials={initials} sizeClass="h-8 w-8" textClass="text-[11px]" />
        </Link>
      </div>
    </header>
  )
}
