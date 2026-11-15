import { NavLink } from "react-router"
import { Logo } from "@/components/brand/Logo.tsx"
import { useLedger } from "@/components/ledger/ledger-state.tsx"
import { NAV_ITEMS } from "@/components/layout/nav.ts"
import { cn } from "@/lib/utils.ts"

function NavLinks({
  className,
  compact = false,
}: {
  className?: string
  compact?: boolean
}) {
  return (
    <div className={className}>
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                "text-muted-foreground transition-colors hover:bg-white/5 hover:text-white",
                compact
                  ? "flex flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-center text-[10px] leading-none"
                  : "flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm",
                isActive && "nav-active"
              )
            }
          >
            <Icon className={compact ? "size-4" : "size-[18px]"} />
            {item.label}
          </NavLink>
        )
      })}
    </div>
  )
}

export function Sidebar() {
  const { displayName } = useLedger()
  const greeting = displayName.trim() || "Jason"

  return (
    <aside className="hidden w-[272px] shrink-0 flex-col px-5 py-8 lg:flex">
      <Logo />
      <p className="mt-10 text-[1.7rem] leading-[1.15] font-medium tracking-tight text-white">
        Welcome
        <br />
        Back, {greeting}
      </p>
      <nav aria-label="Primary" className="mt-8">
        <NavLinks className="flex flex-col gap-1" />
      </nav>
    </aside>
  )
}

export function MobileNav() {
  const { displayName } = useLedger()
  const greeting = displayName.trim() || "Jason"

  return (
    <>
      <div className="flex items-center justify-between border-b border-[#191C2F] px-4 py-3 lg:hidden">
        <Logo />
        <p className="text-sm text-muted-foreground">{greeting}</p>
      </div>
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#191C2F] bg-[#070B17] px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        <NavLinks compact className="grid grid-cols-5" />
      </nav>
    </>
  )
}
