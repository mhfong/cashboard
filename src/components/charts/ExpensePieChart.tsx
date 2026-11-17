import { useRef, useState, type MouseEvent } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { enterFromCorner } from "@/components/dashboard/enter.ts"
import {
  PanelEmpty,
  PanelSkeleton,
  type DashboardView,
} from "@/components/dashboard/panel-state.tsx"
import { formatHkd } from "@/lib/money.ts"
import { cn } from "@/lib/utils.ts"

type ChartMode = "donut" | "pie"

type Slice = {
  category: string
  amount: number
  color: string
  active: boolean
  percent: number
  path: string
}

function polar(radius: number, angle: number): [number, number] {
  const rad = (angle * Math.PI) / 180
  return [50 + radius * Math.cos(rad), 50 + radius * Math.sin(rad)]
}

function slicePath(start: number, end: number, mode: ChartMode): string {
  const radius = 38
  const inner = mode === "donut" ? 24 : 0
  const sweep = end - start
  if (sweep >= 359.9) {
    if (mode === "pie") {
      return `M 50 50 m -${radius} 0 a ${radius} ${radius} 0 1 1 ${radius * 2} 0 a ${radius} ${radius} 0 1 1 -${radius * 2} 0`
    }
    return `M ${50 + radius} 50 A ${radius} ${radius} 0 1 1 ${50 - radius} 50 A ${radius} ${radius} 0 1 1 ${50 + radius} 50 M ${50 + inner} 50 A ${inner} ${inner} 0 1 0 ${50 - inner} 50 A ${inner} ${inner} 0 1 0 ${50 + inner} 50 Z`
  }
  const large = sweep > 180 ? 1 : 0
  const [x1, y1] = polar(radius, start)
  const [x2, y2] = polar(radius, end)
  if (mode === "pie") {
    return `M 50 50 L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`
  }
  const [ix1, iy1] = polar(inner, start)
  const [ix2, iy2] = polar(inner, end)
  return `M ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} L ${ix2} ${iy2} A ${inner} ${inner} 0 ${large} 0 ${ix1} ${iy1} Z`
}

/** Largest slice is red; the smallest is purple. Steps follow the hue wheel. */
const RED_TO_PURPLE = [
  "#f07178",
  "#ecc46b",
  "#68d391",
  "#56d4c8",
  "#76b9f0",
  "#a78bfa",
] as const

function redToPurple(index: number, count: number): string {
  const fromLargest = count <= 1 ? 0 : count - 1 - index
  const slot = Math.round(
    (fromLargest / Math.max(count - 1, 1)) * (RED_TO_PURPLE.length - 1)
  )
  return RED_TO_PURPLE[slot] ?? RED_TO_PURPLE[0]
}

function layoutSlices(
  categories: readonly { category: string; amount: number }[],
  hidden: ReadonlySet<string>,
  mode: ChartMode
): { slices: Slice[]; activeTotal: number } {
  const ordered = [...categories].sort(
    (a, b) => a.amount - b.amount || a.category.localeCompare(b.category)
  )
  const activeTotal = ordered.reduce(
    (sum, item) => (hidden.has(item.category) ? sum : sum + item.amount),
    0
  )
  let cursor = 0
  const slices = ordered.map((item, index) => {
    const active = !hidden.has(item.category) && activeTotal > 0
    const share = active ? item.amount / activeTotal : 0
    const start = cursor
    const end = cursor + share * 360
    if (active) cursor = end
    return {
      category: item.category,
      amount: item.amount,
      color: redToPurple(index, ordered.length),
      active,
      percent: active ? Math.round(share * 100) : 0,
      path: active ? slicePath(start, end, mode) : "",
    }
  })
  return { slices, activeTotal }
}

export function ExpensePieChart({
  categories,
  view = "ready",
  delay = 0,
}: {
  categories: readonly { category: string; amount: number }[]
  view?: DashboardView
  delay?: number
}) {
  const reduce = useReducedMotion()
  const wrapRef = useRef<HTMLDivElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<ChartMode>("donut")
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const [hovered, setHovered] = useState<string | null>(null)
  const showChart = view === "ready" && categories.length > 0
  const { slices, activeTotal } = layoutSlices(categories, hidden, mode)
  const drawn = [
    ...slices.filter((slice) => slice.category !== hovered),
    ...slices.filter((slice) => slice.category === hovered),
  ]

  function toggle(category: string) {
    setHidden((current) => {
      const next = new Set(current)
      if (next.has(category)) {
        next.delete(category)
        return next
      }
      const visible = categories.filter((item) => !next.has(item.category))
      if (visible.length <= 1) return current
      next.add(category)
      return next
    })
  }

  function showTip(
    event: MouseEvent<SVGPathElement>,
    slice: Slice
  ) {
    const wrap = wrapRef.current
    const tip = tipRef.current
    if (!wrap || !tip) return
    const rect = wrap.getBoundingClientRect()
    tip.style.left = `${event.clientX - rect.left + 12}px`
    tip.style.top = `${event.clientY - rect.top - 28}px`
    tip.style.opacity = "1"
    tip.replaceChildren(
      Object.assign(document.createElement("strong"), {
        textContent: slice.category,
      }),
      document.createElement("br"),
      Object.assign(document.createElement("span"), {
        textContent: `${formatHkd(slice.amount, { digits: 0 })} (${slice.percent}%)`,
      })
    )
    setHovered(slice.category)
  }

  function hideTip() {
    const tip = tipRef.current
    if (tip) tip.style.opacity = "0"
    setHovered(null)
  }

  return (
    <motion.section
      className="category-chart ledger-card ledger-hover p-6"
      {...enterFromCorner(reduce, delay)}
    >
      <div className="category-chart-header">
        <h2 className="category-chart-title">Expense by category</h2>
        <div className="category-pill-group" role="group" aria-label="Chart shape">
          {(["donut", "pie"] as const).map((option) => (
            <button
              key={option}
              type="button"
              className={cn("category-pill", mode === option && "active")}
              aria-pressed={mode === option}
              onClick={() => setMode(option)}
            >
              {option === "donut" ? "Donut" : "Pie"}
            </button>
          ))}
        </div>
      </div>
      {view === "loading" ? <PanelSkeleton className="h-48" /> : null}
      {view === "empty" || (view === "ready" && categories.length === 0) ? (
        <PanelEmpty
          title="No data yet"
          detail="Category totals will show here once this preview has sample expenses."
        />
      ) : null}
      {showChart ? (
        <div className="category-chart-grid">
          <div
            ref={wrapRef}
            className="category-svg-wrap"
            onMouseLeave={hideTip}
          >
            <svg
              className="category-pie-svg"
              viewBox="0 0 100 100"
              role="img"
              aria-label="Average expense by category"
              data-mode={mode}
            >
              {drawn.map((slice) =>
                slice.active ? (
                  <path
                    key={slice.category}
                    className="category-slice"
                    d={slice.path}
                    fill={slice.color}
                    stroke="#1b1e26"
                    strokeWidth="1.5"
                    onMouseMove={(event) => showTip(event, slice)}
                    onMouseLeave={hideTip}
                  />
                ) : null
              )}
            </svg>
            <div className={cn("category-center", mode === "pie" && "is-pie")}>
              <div className="category-center-label">Avg expense</div>
              <div className="category-center-value" data-testid="category-total">
                {formatHkd(activeTotal, { digits: 0 })}
              </div>
            </div>
            <div className="category-tooltip" ref={tipRef} role="tooltip" />
          </div>
          <div className="category-legend">
            {slices.map((slice) => (
              <button
                key={slice.category}
                type="button"
                className={cn("category-legend-item", !slice.active && "disabled")}
                aria-pressed={slice.active}
                onClick={() => toggle(slice.category)}
              >
                <span className="category-legend-left">
                  <span
                    className="category-legend-dot"
                    style={{ background: slice.color }}
                  />
                  <span className="category-legend-label">{slice.category}</span>
                </span>
                <span className="category-legend-val">{slice.percent}%</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </motion.section>
  )
}
