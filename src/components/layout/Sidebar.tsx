import { NavLink } from "react-router"
import { Logo } from "@/components/brand/Logo.tsx"
import { NAV_GROUPS } from "@/components/layout/nav.ts"
import { MONTHLY_FLOW } from "@/data/sample.ts"
import { cn } from "@/lib/utils.ts"

const latestMonth = MONTHLY_FLOW[MONTHLY_FLOW.length - 1]
const monthSpendShare = latestMonth
  ? Math.min(100, Math.round((latestMonth.expense / latestMonth.income) * 100))
  : 0

export function Sidebar({
  onNavigate,
  className,
}: {
  onNavigate?: () => void
  className?: string
}) {
  return (
    <aside
      className={cn(
        "sticky top-0 flex h-svh w-[240px] shrink-0 flex-col border-r border-[#282c37] bg-[#13151a]",
        className
      )}
    >
      <div className="flex items-center gap-2 px-4 pt-4">
        <Logo />
        <span className="font-mono-num rounded-full border border-[#282c37] px-1.5 py-0.5 text-[10px] text-[#64748b]">
          v0.1
        </span>
      </div>
      <div className="mx-3 mt-4 rounded-lg border border-[#282c37] bg-[#1b1e26] px-3 py-2">
        <p className="text-[13px] font-medium text-[#e2e8f0]">CashBoard</p>
        <p className="text-[11px] text-[#64748b]">Personal</p>
      </div>
      <nav aria-label="Primary" className="mt-4 flex-1 space-y-4 overflow-y-auto px-2">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-2 pb-1 text-[10px] font-medium tracking-wide text-[#64748b] uppercase">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] font-medium text-[#94a3b8] hover:bg-[#1b1e26] hover:text-[#e2e8f0]",
                        isActive && "nav-active"
                      )
                    }
                  >
                    <Icon className="size-4" />
                    {item.label}
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-[#282c37] p-3">
        {latestMonth ? (
          <div className="mb-3">
            <div className="mb-1 flex items-center justify-between text-[10px] text-[#64748b]">
              <span>{latestMonth.label} spend</span>
              <span className="font-mono-num">{monthSpendShare}%</span>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-[#282c37]">
              <div
                className="h-full rounded-full bg-[#e59960]"
                style={{ width: `${monthSpendShare}%` }}
              />
            </div>
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-full bg-gradient-to-br from-[#e59960] to-[#a78bfa] p-px">
            <span className="flex size-full items-center justify-center rounded-full bg-[#13151a] text-xs font-medium text-[#e2e8f0]">
              J
            </span>
          </span>
          <span>
            <span className="block text-[13px] font-medium text-[#e2e8f0]">Jason</span>
            <span className="block text-[11px] text-[#64748b]">Sample profile</span>
          </span>
        </div>
      </div>
    </aside>
  )
}
