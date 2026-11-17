import { useEffect, useMemo, useState } from "react"
import { Menu, Search } from "lucide-react"
import { useLocation, useNavigate } from "react-router"
import { NAV_ITEMS, PAGE_CRUMBS } from "@/components/layout/nav.ts"

export function ShellHeader({ onMenu }: { onMenu: () => void }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const crumb = PAGE_CRUMBS[location.pathname] ?? ["CashBoard", "Preview"]
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return NAV_ITEMS.filter((item) =>
      needle ? item.label.toLowerCase().includes(needle) : true
    )
  }, [query])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setOpen(true)
      }
      if (event.key === "Escape") setOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  function go(to: string) {
    navigate(to)
    setOpen(false)
    setQuery("")
  }

  return (
    <header className="saas-header px-4">
      <button
        type="button"
        className="rounded-md p-2 text-[#94a3b8] hover:bg-[#1b1e26] hover:text-[#e2e8f0] lg:hidden"
        aria-label="Open navigation"
        onClick={onMenu}
      >
        <Menu className="size-4" />
      </button>
      <p className="min-w-0 truncate text-[13px] text-[#94a3b8]">
        {crumb[0]}
        <span className="px-1.5 text-[#64748b]">/</span>
        <span className="text-[#e2e8f0]">{crumb[1]}</span>
      </p>
      <div className="ml-auto">
        <button
          type="button"
          className="flex h-9 w-[220px] max-w-[46vw] items-center gap-2 rounded-lg border border-[#282c37] bg-[#1b1e26] px-3 text-left text-[13px] text-[#64748b]"
          onClick={() => setOpen(true)}
        >
          <Search className="size-3.5" />
          <span className="flex-1 truncate">Quick actions…</span>
          <kbd className="font-mono-num hidden text-[10px] sm:inline">⌘K</kbd>
        </button>
      </div>
      {open ? (
        <div className="fixed inset-0 z-40" role="presentation">
          <button
            type="button"
            aria-label="Close quick actions"
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
          />
          <div className="absolute top-16 left-1/2 w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border border-[#282c37] bg-[#232732] p-2 shadow-xl">
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Jump to a page"
              aria-label="Quick actions"
              className="mb-2 h-9 w-full rounded-lg border border-[#282c37] bg-[#13151a] px-3 text-sm text-[#e2e8f0] outline-none"
            />
            <ul>
              {matches.map((item) => (
                <li key={item.to}>
                  <button
                    type="button"
                    className="flex w-full rounded-lg px-3 py-2 text-left text-sm text-[#e2e8f0] hover:bg-[#1b1e26]"
                    onClick={() => go(item.to)}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
              {matches.length === 0 ? (
                <li className="px-3 py-2 text-sm text-[#64748b]">No matching pages.</li>
              ) : null}
            </ul>
          </div>
        </div>
      ) : null}
    </header>
  )
}
