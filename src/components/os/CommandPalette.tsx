import { useMemo, useState } from "react"
import { useNavigate } from "react-router"
import { useOs } from "@/os/store.tsx"

export function CommandPalette() {
  const navigate = useNavigate()
  const { paletteOpen, setPaletteOpen, toggleHealth, replayInit } = useOs()
  const [query, setQuery] = useState("")
  const visibleQuery = paletteOpen ? query : ""

  const actions = useMemo(
    () => [
      { label: "Go to Dashboard", hint: "/dashboard", dot: "bg-accent-purple", run: () => navigate("/dashboard") },
      { label: "Go to Transactions", hint: "/transactions", dot: "bg-accent-blue", run: () => navigate("/transactions") },
      { label: "Go to Billing", hint: "/billing", dot: "bg-accent-amber", run: () => navigate("/billing") },
      { label: "Go to Investment", hint: "/investment", dot: "bg-accent-green", run: () => navigate("/investment") },
      { label: "Go to Settings", hint: "/settings", dot: "bg-[#94a3b8]", run: () => navigate("/settings") },
      { label: "Toggle Health / Risk", hint: "Preview", dot: "bg-accent-red", run: toggleHealth },
      { label: "Replay Init", hint: "Animation", dot: "bg-accent-purple", run: replayInit },
    ],
    [navigate, toggleHealth, replayInit]
  )

  const items = actions.filter((action) => {
    const q = visibleQuery.trim().toLowerCase()
    return !q || action.label.toLowerCase().includes(q) || action.hint.toLowerCase().includes(q)
  })

  if (!paletteOpen) return null

  function close() {
    setPaletteOpen(false)
    setQuery("")
  }

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-start justify-center p-4 pt-20"
      onClick={close}
    >
      <div className="saas-card w-full max-w-lg overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2.5 border-b border-subtle px-4 py-3">
          <svg className="h-4 w-4 shrink-0 text-[#64748b]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            autoFocus
            value={visibleQuery}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to page or run action..."
            className="w-full bg-transparent text-xs text-white placeholder-[#64748b] focus:outline-none sm:text-sm"
          />
          <button
            type="button"
            className="cursor-pointer rounded border border-subtle bg-elevated px-2 py-0.5 font-mono text-[11px] text-[#94a3b8] hover:text-white"
            onClick={close}
          >
            ESC
          </button>
        </div>
        <div className="max-h-72 space-y-1 overflow-y-auto p-2 text-xs">
          {items.map((action) => (
            <button
              key={action.label}
              type="button"
              className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left hover:bg-elevated"
              onClick={() => {
                close()
                action.run()
              }}
            >
              <span className="flex items-center gap-2.5 font-medium text-white">
                <span className={`h-2 w-2 rounded-full ${action.dot}`} />
                {action.label}
              </span>
              <span className="font-mono text-[11px] text-[#64748b]">{action.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
