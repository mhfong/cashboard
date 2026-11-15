import { useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { enterFromCorner } from "@/components/dashboard/enter.ts"
import {
  PanelEmpty,
  PanelSkeleton,
  type DashboardView,
} from "@/components/dashboard/panel-state.tsx"
import { categoryColor } from "@/lib/category-colors.ts"
import { formatHkd } from "@/lib/money.ts"
import { cn } from "@/lib/utils.ts"

function slicePath(
  cx: number,
  cy: number,
  radius: number,
  start: number,
  end: number
): string {
  const large = end - start > Math.PI ? 1 : 0
  const x1 = cx + radius * Math.cos(start)
  const y1 = cy + radius * Math.sin(start)
  const x2 = cx + radius * Math.cos(end)
  const y2 = cy + radius * Math.sin(end)
  return `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`
}

function layoutSlices(
  categories: readonly { category: string; amount: number }[],
  total: number
) {
  const slices: {
    category: string
    amount: number
    path: string
    color: string
  }[] = []
  let angle = -Math.PI / 2
  for (const item of categories) {
    const sweep = total === 0 ? 0 : (item.amount / total) * Math.PI * 2
    const end = angle + sweep
    slices.push({
      category: item.category,
      amount: item.amount,
      path: slicePath(100, 100, 78, angle, end),
      color: categoryColor(item.category),
    })
    angle = end
  }
  return slices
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
  const [activeName, setActiveName] = useState<string | null>(null)
  const total = categories.reduce((sum, item) => sum + item.amount, 0)
  const slices = layoutSlices(categories, total)
  const active = slices.find((slice) => slice.category === activeName)

  return (
    <motion.section
      className="ledger-card ledger-hover p-5"
      {...enterFromCorner(reduce, delay)}
    >
      <h2 className="text-lg font-medium text-white">Expense by category</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Average of the last 3 months. Sample split only.
      </p>
      <p className="mt-2 min-h-5 text-xs text-muted-foreground" role="status">
        {active
          ? `${active.category}: ${formatHkd(active.amount, { digits: 0 })} sample average.`
          : "Hover a slice for the sample amount."}
      </p>
      {view === "loading" ? <PanelSkeleton className="mt-4 h-48" /> : null}
      {view === "empty" || (view === "ready" && categories.length === 0) ? (
        <PanelEmpty
          title="No data yet"
          detail="Category totals will show here once this preview has sample expenses."
        />
      ) : null}
      {view === "ready" && categories.length > 0 ? (
      <div className="mt-4 flex flex-col items-center gap-5 md:flex-row">
        <div className={cn("shrink-0", !reduce && "ledger-pie-stage")}>
          <svg
            viewBox="0 0 200 200"
            className={cn("h-48 w-48", !reduce && "ledger-pie-expand")}
            role="img"
            aria-label="Pie chart of average expense by category"
          >
            {!reduce
              ? slices.map((slice) => (
                  <path
                    key={`${slice.category}-depth`}
                    d={slice.path}
                    transform="translate(0 5)"
                    fill="oklch(0.1 0.02 275)"
                  />
                ))
              : null}
            {slices.map((slice) => (
              <path
                key={slice.category}
                d={slice.path}
                fill={slice.color}
                stroke="oklch(0.185 0.02 275)"
                strokeWidth="2"
                onMouseEnter={() => setActiveName(slice.category)}
                onMouseLeave={() => setActiveName(null)}
              />
            ))}
          </svg>
        </div>
        <ul className="grid w-full gap-2 text-sm">
          {slices.map((slice) => (
            <li
              key={slice.category}
              className="flex items-center justify-between gap-3 rounded-lg px-1 py-0.5 hover:bg-white/5"
              onMouseEnter={() => setActiveName(slice.category)}
              onMouseLeave={() => setActiveName(null)}
            >
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: slice.color }}
                />
                {slice.category}
              </span>
              <span className="text-white tabular-nums">
                {total === 0
                  ? "0%"
                  : `${Math.round((slice.amount / total) * 100)}%`}
              </span>
            </li>
          ))}
        </ul>
      </div>
      ) : null}
    </motion.section>
  )
}
