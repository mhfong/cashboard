import { NavLink } from "react-router"
import { BrandMark, CategoryIcon, GradientAvatar } from "@/os/BrandMark.tsx"
import { formatHkdInt } from "@/os/format.ts"
import { cn } from "@/lib/utils.ts"
import { NAV_ITEMS, TONE_CLASS } from "@/components/layout/nav.ts"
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
    <svg className="h-4 w-4 text-[#94a3b8]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  )
}

export function Sidebar({
  onNavigate,
  onLogout,
  className,
}: {
  onNavigate?: () => void
  onLogout?: () => void
  className?: string
}) {
  const { kpis, displayName, initials, transactions, dueCount } = useOs()

  return (
    <aside
      className={cn(
        "fixed top-0 left-0 z-50 flex h-screen w-[240px] shrink-0 flex-col justify-between border-r border-subtle bg-chrome transition-transform duration-200 lg:sticky lg:translate-x-0",
        className
      )}
    >
      <div>
        <div className="border-b border-subtle p-4">
          <NavLink to="/dashboard" onClick={onNavigate} className="flex items-center gap-2.5">
            <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg">
              <BrandMark />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[15px] font-semibold tracking-tight text-white">CashBoard</span>
                <span className="rounded border border-subtle bg-elevated px-1.5 py-0.5 font-mono text-[9px] text-[#94a3b8]">HKD</span>
              </div>
              <div className="font-mono text-[10px] tracking-wider text-[#64748b] uppercase">Personal Finance OS</div>
            </div>
          </NavLink>
        </div>
        <nav className="space-y-1 p-3 text-[13px] font-medium" aria-label="Main Navigation">
          <div className="px-2.5 py-1 font-mono text-[10px] tracking-wider text-[#64748b] uppercase">Navigation</div>
          {NAV_ITEMS.map((item) => {
            const bgCls = TONE_CLASS[item.tone].split(" ")[1]
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    "relative flex items-center justify-between rounded-lg border border-transparent px-2.5 py-2 text-[#94a3b8] transition-colors hover:bg-surface hover:text-white",
                    isActive && "border-strong bg-elevated text-white"
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={cn("absolute top-2 bottom-2 left-0 w-[3px] rounded-r", bgCls, !isActive && "hidden")} />
                    <span className="flex items-center gap-2.5">
                      <NavGlyph to={item.to} />
                      <span>{item.label}</span>
                    </span>
                    {item.to === "/transactions" ? (
                      <span className="rounded border border-subtle bg-elevated px-1.5 font-mono text-[10px] text-[#94a3b8] tabular-nums">
                        {transactions.length}
                      </span>
                    ) : item.to === "/billing" ? (
                      <span className="rounded badge-amber px-1.5 font-mono text-[10px] tabular-nums">{dueCount} due</span>
                    ) : item.to === "/investment" ? (
                      <span className="rounded badge-green px-1.5 font-mono text-[10px]">IBKR</span>
                    ) : item.hint ? (
                      <span className="font-mono text-[10px] text-[#64748b]">{item.hint}</span>
                    ) : null}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>
      </div>
      <div className="space-y-3 border-t border-subtle p-3.5">
        <div className="space-y-2 rounded-xl border border-subtle bg-surface p-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[#94a3b8]">Current Cash</span>
            <span className="font-mono font-semibold text-accent-green tabular-nums">{formatHkdInt(kpis.totalCash)}</span>
          </div>
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-chrome gap-0.5">
            <div className="h-full bg-accent-green" style={{ width: "58%" }} />
            <div className="h-full bg-accent-cyan" style={{ width: "26%" }} />
            <div className="h-full bg-accent-orange" style={{ width: "16%" }} />
          </div>
          <div className="flex items-center justify-between font-mono text-[10px] text-[#64748b]">
            <span>CHK + SAV</span>
            <span className="text-accent-cyan">HKD Base</span>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 px-1">
          <NavLink to="/settings" onClick={onNavigate} className="group flex min-w-0 items-center gap-2.5">
            <GradientAvatar initials={initials} />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-xs font-semibold text-white transition-colors group-hover:text-accent-orange">{displayName}</div>
              <div className="truncate font-mono text-[10px] text-[#64748b]">Preview · HKD</div>
            </div>
          </NavLink>
          <button
            type="button"
            title="Log out to /login"
            className="shrink-0 cursor-pointer rounded-lg border border-subtle bg-surface px-2 py-1 font-mono text-[11px] text-[#94a3b8] transition-colors hover:border-strong hover:bg-elevated hover:text-accent-red"
            onClick={onLogout}
          >
            Log out
          </button>
        </div>
      </div>
    </aside>
  )
}
