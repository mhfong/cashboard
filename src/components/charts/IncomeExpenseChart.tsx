import { useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { enterFromCorner } from "@/components/dashboard/enter.ts"
import { PanelEmpty, PanelSkeleton, type DashboardView } from "@/components/dashboard/panel-state.tsx"
import { periodAverages, type MonthFlow } from "@/lib/dashboard.ts"
import { formatHkd } from "@/lib/money.ts"

function axisLabel(value: number): string {
  if (value >= 1000) return `${Math.round(value / 1000)}k`
  return String(Math.round(value))
}

function incomePath(
  months: readonly MonthFlow[],
  padL: number,
  slot: number,
  y: (value: number) => number
) {
  return months
    .map((month, index) => {
      const x = padL + slot * index + slot / 2
      return `${index === 0 ? "M" : "L"} ${x} ${y(month.income)}`
    })
    .join(" ")
}

export function IncomeExpenseChart({
  months,
  view = "ready",
  delay = 0,
}: {
  months: readonly MonthFlow[]
  view?: DashboardView
  delay?: number
}) {
  const reduce = useReducedMotion()
  const [activeId, setActiveId] = useState<string | null>(null)
  const showChart = view === "ready" && months.length > 0
  const width = 640
  const height = 260
  const padL = 36
  const padR = 8
  const padT = 12
  const padB = 28
  const innerW = width - padL - padR
  const innerH = height - padT - padB
  const averageExpense = months.length ? periodAverages(months).expense : 0
  const max = Math.max(
    1,
    averageExpense,
    ...months.flatMap((month) => [month.income, month.expense])
  )
  const y = (value: number) => padT + innerH - (value / max) * innerH
  const slot = months.length === 0 ? innerW : innerW / months.length
  const active = months.find((month) => month.id === activeId)

  return (
    <motion.section
      className="ledger-card ledger-hover p-5"
      {...enterFromCorner(reduce, delay)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-medium text-white">Income and expense</h2>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[var(--chart-up)]" />
            Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#e59960]" />
            Expense
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0 w-4 border-t border-dashed border-[#ecc46b]" />
            3-mo avg
          </span>
        </div>
      </div>
      {view === "loading" ? <PanelSkeleton className="mt-4 h-64" /> : null}
      {view === "empty" || (view === "ready" && months.length === 0) ? (
        <PanelEmpty
          title="No data yet"
          detail="Income and expense will show here once this preview has sample months."
        />
      ) : null}
      {showChart ? (
      <>
      <p className="mt-2 min-h-5 text-xs text-muted-foreground" role="status">
        {active
          ? `${active.label} sample: income ${formatHkd(active.income, { digits: 0 })}, expense ${formatHkd(active.expense, { digits: 0 })}, net ${formatHkd(active.income - active.expense, { signed: true, digits: 0 })}.`
          : "Hover a month for the sample amounts."}
      </p>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mt-2 h-64 w-full"
        role="img"
        aria-label="Monthly income as a line and expense as bars"
      >
        <line
          x1={padL}
          x2={width - padR}
          y1={y(averageExpense)}
          y2={y(averageExpense)}
          stroke="#ecc46b"
          strokeDasharray="5 4"
          strokeWidth="1.25"
        />
        {[0, 0.5, 1].map((step) => {
          const value = max * step
          const yPos = y(value)
          return (
            <g key={step}>
              <line
                x1={padL}
                x2={width - padR}
                y1={yPos}
                y2={yPos}
                stroke="#282c37"
              />
              <text
                x={padL - 6}
                y={yPos + 4}
                textAnchor="end"
                fill="#64748b"
                fontSize="11"
                fontFamily="JetBrains Mono Variable, ui-monospace, monospace"
              >
                {axisLabel(value)}
              </text>
            </g>
          )
        })}
        {months.map((month, index) => {
          const center = padL + slot * index + slot / 2
          const barWidth = Math.min(22, slot * 0.38)
          const top = y(month.expense)
          const bottom = y(0)
          return (
            <g key={month.id}>
              <rect
                x={center - barWidth / 2}
                y={top}
                width={barWidth}
                height={Math.max(0, bottom - top)}
                rx="3"
                fill="#e59960"
                opacity="0.9"
                className={reduce ? undefined : "ledger-bar-grow"}
                style={
                  reduce ? undefined : { animationDelay: `${index * 60}ms` }
                }
              />
              <text
                x={center}
                y={height - 8}
                textAnchor="middle"
                fill="#64748b"
                fontSize="12"
                fontFamily="JetBrains Mono Variable, ui-monospace, monospace"
              >
                {month.label}
              </text>
            </g>
          )
        })}
        <path
          d={incomePath(months, padL, slot, y)}
          fill="none"
          stroke="var(--chart-up)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          className={reduce ? undefined : "ledger-line-draw"}
          style={
            reduce
              ? undefined
              : { strokeDasharray: 1600, strokeDashoffset: 1600 }
          }
        />
        {months.map((month, index) => {
          const center = padL + slot * index + slot / 2
          return (
            <circle
              key={`${month.id}-income`}
              cx={center}
              cy={y(month.income)}
              r="3.5"
              fill="var(--chart-up)"
            />
          )
        })}
        {months.map((month, index) => (
          <rect
            key={`${month.id}-hit`}
            x={padL + slot * index}
            y={padT}
            width={slot}
            height={innerH}
            fill="transparent"
            onMouseEnter={() => setActiveId(month.id)}
            onMouseLeave={() => setActiveId(null)}
            onFocus={() => setActiveId(month.id)}
            onBlur={() => setActiveId(null)}
          />
        ))}
      </svg>
      </>
      ) : null}
    </motion.section>
  )
}
