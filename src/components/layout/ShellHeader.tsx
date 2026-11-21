import { useEffect } from "react"
import { Menu, Search } from "lucide-react"
import { useLocation } from "react-router"
import { PageTitle } from "@/components/ledger/PageTitle.tsx"
import { PAGE_CRUMBS } from "@/components/layout/nav.ts"
import { CommandPalette } from "@/obsidian/palette.tsx"
import { riskPill } from "@/obsidian/model.ts"
import { useObsidian, type Timeframe } from "@/obsidian/state.tsx"
import { cn } from "@/lib/utils.ts"

const FRAMES: Timeframe[] = ["1M", "6M", "1Y", "ALL"]

export function ShellHeader({ onMenu }: { onMenu: () => void }) {
  const location = useLocation()
  const dash = location.pathname === "/dashboard"
  const crumb = PAGE_CRUMBS[location.pathname] ?? ["CashBoard", "Preview"]
  const { setPaletteOpen, timeframe, setTimeframe, replayInit, health } = useObsidian()

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setPaletteOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [setPaletteOpen])

  return (
    <header className="saas-header px-4">
      <PageTitle title={crumb[1]} />
      <button
        type="button"
        className="rounded-md p-2 text-[#94a3b8] hover:bg-[#1b1e26] hover:text-[#e2e8f0] lg:hidden"
        aria-label="Open navigation"
        onClick={onMenu}
      >
        <Menu className="size-4" />
      </button>
      {dash ? (
        <h1 className="truncate text-sm font-medium text-[#e2e8f0]">Dashboard</h1>
      ) : (
        <p className="min-w-0 truncate text-[13px] text-[#94a3b8]">
          {crumb[0]}
          <span className="px-1.5 text-[#64748b]">/</span>
          <span className="text-[#e2e8f0]">{crumb[1]}</span>
        </p>
      )}
      <div className="ml-auto flex items-center gap-2">
        {dash ? (
          <>
            <span className={cn("obs-badge hidden md:inline-flex", health.level === "critical" ? "is-red" : health.level === "warning" ? "is-amber" : "is-green")}>
              {riskPill(health.level, health.count)}
            </span>
            <div className="category-pill-group hidden sm:flex">
              {FRAMES.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={cn("category-pill", timeframe === item && "active")}
                  aria-pressed={timeframe === item}
                  onClick={() => setTimeframe(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            <button type="button" className="obs-ghost hidden lg:inline-flex" onClick={replayInit}>
              Replay Init
            </button>
          </>
        ) : null}
        <button
          type="button"
          className="flex h-9 w-[180px] max-w-[34vw] items-center gap-2 rounded-lg border border-[#282c37] bg-[#1b1e26] px-3 text-left text-[13px] text-[#64748b]"
          onClick={() => setPaletteOpen(true)}
        >
          <Search className="size-3.5" />
          <span className="flex-1 truncate">Quick actions…</span>
          <kbd className="font-mono-num hidden text-[10px] sm:inline">⌘K</kbd>
        </button>
        {dash ? (
          <span className="user-avatar-ring sm" aria-hidden>
            <span>MF</span>
          </span>
        ) : null}
      </div>
      <CommandPalette />
    </header>
  )
}
