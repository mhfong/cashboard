import type { MonthFlow } from "@/lib/dashboard.ts"

function axisLabel(value: number): string {
  if (value >= 1000) return `${Math.round(value / 1000)}k`
  return String(Math.round(value))
}

export function IncomeExpenseChart({
  months,
}: {
  months: readonly MonthFlow[]
}) {
  const width = 640
  const height = 260
  const padL = 36
  const padR = 8
  const padT = 12
  const padB = 28
  const innerW = width - padL - padR
  const innerH = height - padT - padB
  const max = Math.max(
    1,
    ...months.flatMap((month) => [month.income, month.expense])
  )
  const y = (value: number) => padT + innerH - (value / max) * innerH
  const slot = months.length === 0 ? innerW : innerW / months.length
  const incomePoints = months.map((month, index) => {
    const x = padL + slot * index + slot / 2
    return `${x},${y(month.income)}`
  })

  return (
    <section className="ledger-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-medium text-white">Income and expense</h2>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[var(--chart-up)]" />
            Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-negative" />
            Expense
          </span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mt-4 h-64 w-full"
        role="img"
        aria-label="Monthly income as a line and expense as bars"
      >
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
                stroke="oklch(1 0 0 / 8%)"
              />
              <text
                x={padL - 6}
                y={yPos + 4}
                textAnchor="end"
                fill="oklch(0.74 0.02 270)"
                fontSize="11"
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
                fill="var(--negative)"
                opacity="0.9"
              />
              <text
                x={center}
                y={height - 8}
                textAnchor="middle"
                fill="oklch(0.74 0.02 270)"
                fontSize="12"
              >
                {month.label}
              </text>
            </g>
          )
        })}
        <polyline
          points={incomePoints.join(" ")}
          fill="none"
          stroke="var(--chart-up)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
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
      </svg>
    </section>
  )
}
