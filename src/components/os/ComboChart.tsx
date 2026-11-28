import { useMemo, useState } from "react"
import { comboSeries, smoothCurvePath } from "@/os/logic.ts"
import { formatHkdInt } from "@/os/format.ts"
import type { ComboRange, MonthlyPoint } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

export function ComboChart({
  series,
  range,
  onRange,
  showBars,
  showLine,
  onToggleBars,
  onToggleLine,
  initKey,
}: {
  series: MonthlyPoint[]
  range: ComboRange
  onRange: (range: ComboRange) => void
  showBars: boolean
  showLine: boolean
  onToggleBars: () => void
  onToggleLine: () => void
  initKey: number
}) {
  const points = comboSeries(series, range)
  const [hover, setHover] = useState<number | null>(null)
  const layout = useMemo(() => {
    const w = 1100
    const h = 245
    const padL = 48
    const padR = 16
    const padT = 16
    const padB = 28
    const plotW = w - padL - padR
    const plotH = h - padT - padB
    const maxV = Math.max(...points.flatMap((p) => [p.income, p.expense]), 1)
    const barW = Math.max(8, plotW / points.length * 0.42)
    const mapped = points.map((p, i) => {
      const x = padL + ((i + 0.5) / points.length) * plotW
      return {
        ...p,
        x,
        barH: (p.expense / maxV) * plotH,
        barY: padT + plotH - (p.expense / maxV) * plotH,
        lineY: padT + plotH - (p.income / maxV) * plotH,
        barW,
      }
    })
    const curve = smoothCurvePath(mapped.map((p) => ({ x: p.x, y: p.lineY })))
    return { w, h, padL, padT, plotH, mapped, curve, maxV }
  }, [points])

  const hovered = hover !== null ? layout.mapped[hover] : null

  return (
    <section className="init-reveal saas-card p-5" style={{ animationDelay: "0.38s" }}>
      <div className="flex flex-col justify-between gap-3 border-b border-subtle pb-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-sm font-semibold text-white">Monthly Income vs. Expense</h2>
          <p className="mt-0.5 text-xs text-[#64748b]">Coral Red monthly expense bars paired with Mint Green income curve</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-subtle bg-canvas p-0.5 font-mono text-[11px]">
            {(["6M", "YTD", "ALL"] as const).map((key) => (
              <button
                key={key}
                type="button"
                className={cn(
                  "cursor-pointer rounded-md px-2.5 py-1 transition-colors",
                  range === key ? "bg-elevated font-semibold text-accent-orange" : "text-[#64748b] hover:text-white"
                )}
                onClick={() => onRange(key)}
              >
                {key === "YTD" ? "This Year" : key === "ALL" ? "All Time" : "6M"}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={cn("inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-white", !showBars && "opacity-40")}
            onClick={onToggleBars}
          >
            <span className="h-2.5 w-2.5 rounded-xs bg-accent-red" />Monthly Expense
          </button>
          <button
            type="button"
            className={cn("inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-white", !showLine && "opacity-40")}
            onClick={onToggleLine}
          >
            <span className="h-0.5 w-3 bg-accent-green" />Monthly Income
          </button>
        </div>
      </div>
      <div className="relative mt-4 h-[250px] w-full select-none">
        <svg className="h-full w-full overflow-visible" viewBox={`0 0 ${layout.w} ${layout.h}`} preserveAspectRatio="none">
          {showBars
            ? layout.mapped.map((p, i) => (
                <rect
                  key={`${p.label}-bar-${initKey}`}
                  className="combo-bar-anim"
                  x={p.x - p.barW / 2}
                  y={p.barY}
                  width={p.barW}
                  height={p.barH}
                  rx="3"
                  fill="#f07178"
                  opacity={hover === null || hover === i ? 0.92 : 0.35}
                  style={{ animationDelay: `${i * 40}ms` }}
                />
              ))
            : null}
          {showLine ? (
            <path key={`line-${initKey}`} d={layout.curve} fill="none" stroke="#68d391" strokeWidth="2.4" className="svg-draw-line" />
          ) : null}
          {layout.mapped.map((p, i) => (
            <rect
              key={`${p.label}-hit`}
              x={p.x - layout.w / layout.mapped.length / 2}
              y={0}
              width={layout.w / layout.mapped.length}
              height={layout.h}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          ))}
        </svg>
        {hovered ? (
          <div className="pointer-events-none absolute top-2 left-20 z-30 min-w-[215px] rounded-xl border border-strong bg-chrome/95 p-3 text-xs shadow-2xl backdrop-blur-md">
            <div className="mb-2 border-b border-subtle pb-1.5 font-mono text-[11px] text-[#94a3b8]">{hovered.label}</div>
            <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-[#e2e8f0]"><span className="h-2 w-2 rounded-full bg-accent-green" />Income</span>
                <span className="font-semibold text-accent-green">{formatHkdInt(hovered.income)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-[#e2e8f0]"><span className="h-2.5 w-2.5 rounded-xs bg-accent-red" />Expense</span>
                <span className="font-semibold text-accent-red">{formatHkdInt(hovered.expense)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-subtle pt-1">
                <span className="text-[#94a3b8]">Net Surplus</span>
                <span className="font-semibold text-white">{formatHkdInt(hovered.income - hovered.expense)}</span>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
