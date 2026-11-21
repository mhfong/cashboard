import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router"
import { NAV_ITEMS } from "@/components/layout/nav.ts"
import { riskPill } from "@/obsidian/model.ts"
import { useObsidian } from "@/obsidian/state.tsx"

const SECTIONS = [
  ["comp-03", "KPI cards"],
  ["comp-04", "Cash flow trend"],
  ["comp-05", "Income and expense"],
  ["comp-06", "Expense by category"],
  ["comp-07", "Guardrails"],
  ["comp-08", "Credit timeline"],
  ["comp-09", "Calendar"],
  ["comp-10", "Accounts"],
  ["comp-11", "Cash flow"],
  ["comp-12", "Ledger"],
] as const

export function CommandPalette() {
  const navigate = useNavigate()
  const {
    paletteOpen,
    setPaletteOpen,
    setDonutMode,
    donutMode,
    simulateNext,
    replayInit,
    health,
  } = useObsidian()
  const [query, setQuery] = useState("")
  const [cursor, setCursor] = useState(0)

  const actions = useMemo(() => {
    const rows = [
      ...NAV_ITEMS.map((item) => ({ id: item.to, label: item.label, run: () => navigate(item.to) })),
      ...SECTIONS.map(([id, label]) => ({
        id,
        label: `Jump to ${label}`,
        run: () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }),
      })),
      {
        id: "shape",
        label: donutMode === "donut" ? "Switch chart to pie" : "Switch chart to donut",
        run: () => setDonutMode(donutMode === "donut" ? "pie" : "donut"),
      },
      { id: "risk", label: "Cycle health state", run: simulateNext },
      { id: "replay", label: "Replay Init", run: replayInit },
    ]
    const needle = query.trim().toLowerCase()
    return needle ? rows.filter((row) => row.label.toLowerCase().includes(needle)) : rows
  }, [donutMode, navigate, query, replayInit, setDonutMode, simulateNext])

  useEffect(() => {
    if (!paletteOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowDown") {
        event.preventDefault()
        setCursor((current) => Math.min(actions.length - 1, current + 1))
      } else if (event.key === "ArrowUp") {
        event.preventDefault()
        setCursor((current) => Math.max(0, current - 1))
      } else if (event.key === "Enter") {
        event.preventDefault()
        actions[cursor]?.run()
        setPaletteOpen(false)
        setQuery("")
      } else if (event.key === "Escape") {
        setPaletteOpen(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [actions, cursor, paletteOpen, setPaletteOpen])

  if (!paletteOpen) return null
  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close quick actions"
        className="absolute inset-0 bg-[rgba(10,12,16,0.72)] backdrop-blur-sm"
        onClick={() => setPaletteOpen(false)}
      />
      <div className="absolute top-[12vh] left-1/2 w-[min(540px,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border border-[#3a4050] bg-[#1b1e26] p-3 shadow-2xl">
        <input
          autoFocus
          value={query}
          aria-label="Quick actions"
          placeholder="Jump, toggle, or replay"
          onChange={(event) => {
            setQuery(event.target.value)
            setCursor(0)
          }}
          className="mb-2 h-10 w-full rounded-lg border border-[#282c37] bg-[#13151a] px-3 text-sm text-[#e2e8f0] outline-none"
        />
        <p className="font-mono-num mb-2 text-[11px] text-[#64748b]">{riskPill(health.level, health.count)}</p>
        <ul>
          {actions.map((action, index) => (
            <li key={action.id}>
              <button
                type="button"
                className="flex w-full rounded-lg px-3 py-2 text-left text-sm text-[#e2e8f0] hover:bg-[#232732]"
                style={{ background: index === cursor ? "#232732" : undefined }}
                onMouseEnter={() => setCursor(index)}
                onClick={() => {
                  action.run()
                  setPaletteOpen(false)
                  setQuery("")
                }}
              >
                {action.label}
              </button>
            </li>
          ))}
          {actions.length === 0 ? <li className="px-3 py-2 text-sm text-[#64748b]">No matching actions.</li> : null}
        </ul>
      </div>
    </div>
  )
}
