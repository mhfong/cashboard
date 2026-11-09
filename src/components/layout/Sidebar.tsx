import { NavLink } from "react-router"
import { Logo } from "@/components/brand/Logo.tsx"
import { useLedger } from "@/components/ledger/ledger-state.tsx"
import { NAV_ITEMS } from "@/components/layout/nav.ts"
import { cn } from "@/lib/utils.ts"

function NavLinks({ className }: { className?: string }) {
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
                "flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-white/5 hover:text-white",
                isActive && "nav-active text-white"
              )
            }
          >
            <Icon className="size-[18px]" />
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
    <div className="border-b border-white/6 px-4 py-3 lg:hidden">
      <div className="flex items-center justify-between">
        <Logo />
        <p className="text-sm text-muted-foreground">{greeting}</p>
      </div>
      <nav aria-label="Primary" className="mt-3">
        <NavLinks className="flex gap-1 overflow-x-auto pb-1" />
      </nav>
    </div>
  )
}
