import { useMemo, useRef, useState } from "react"
import { comboAxis, comboSeries, smoothCurvePath } from "@/os/logic.ts"
import { comboMonthTitle, formatComboNet, formatHkdInt } from "@/os/format.ts"
import type { ComboRange, MonthlyPoint } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

const CHART_LEFT = 58
const CHART_RIGHT = 1076
const CHART_TOP = 18
const CHART_BOTTOM = 210

export function ComboChart({
  series,
  range,
  onRange,
  showBars,
  showLine,
  onToggleBars,
  onToggleLine,
  selectedLabel,
  onSelectMonth,
}: {
  series: MonthlyPoint[]
  range: ComboRange
  onRange: (range: ComboRange) => void
  showBars: boolean
  showLine: boolean
  onToggleBars: () => void
  onToggleLine: () => void
  selectedLabel?: string | null
  onSelectMonth?: (label: string) => void
}) {
  const data = comboSeries(series, range)
  const containerRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<{ idx: number; leftPx: number } | null>(null)
  const axis = useMemo(() => {
    const peak = Math.max(0, ...data.map((point) => Math.max(point.income, point.expense)))
    return comboAxis(peak)
  }, [data])

  const layout = useMemo(() => {
    const plotW = CHART_RIGHT - CHART_LEFT
    const plotH = CHART_BOTTOM - CHART_TOP
    const slotW = plotW / Math.max(1, data.length)
    const barW = Math.min(34, Math.max(14, slotW * 0.42))
    const incPts = data.map((d, idx) => {
      const cx = CHART_LEFT + slotW * idx + slotW / 2
      const expH = Math.max(2, (d.expense / axis.maxVal) * plotH)
      const expY = CHART_BOTTOM - expH
      const incY = CHART_BOTTOM - (d.income / axis.maxVal) * plotH
      return {
        x: +cx.toFixed(1),
        y: +incY.toFixed(1),
        expH: +expH.toFixed(1),
        expY: +expY.toFixed(1),
        barW: +barW.toFixed(1),
        d,
      }
    })
    const curve = smoothCurvePath(incPts)
    const area = incPts.length
      ? `${curve} L ${incPts[incPts.length - 1]?.x} ${CHART_BOTTOM} L ${incPts[0]?.x} ${CHART_BOTTOM} Z`
      : ""
    return { plotW, plotH, incPts, curve, area, barW }
  }, [axis.maxVal, data])

  function indexAt(clientX: number) {
    const container = containerRef.current
    if (!container || !layout.incPts.length) return null
    const rect = container.querySelector("#combo-hit-rect")?.getBoundingClientRect()
    if (!rect?.width) return null
    const relX = Math.max(0, Math.min(rect.width - 1, clientX - rect.left))
    return Math.min(layout.incPts.length - 1, Math.floor((relX / rect.width) * layout.incPts.length))
  }

  function showAt(clientX: number) {
    const idx = indexAt(clientX)
    if (idx == null) return
    const container = containerRef.current
    if (!container) return
    const cRect = container.getBoundingClientRect()
    const leftPx = Math.min(cRect.width - 220, Math.max(12, clientX - cRect.left + 14))
    setHover({ idx, leftPx })
  }

  function selectAt(clientX: number) {
    const idx = indexAt(clientX)
    const label = idx == null ? undefined : layout.incPts[idx]?.d.label
    if (label) onSelectMonth?.(label)
  }

  const hovered = hover ? layout.incPts[hover.idx] : null
  const net = hovered ? hovered.d.income - hovered.d.expense : 0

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
      <div ref={containerRef} className="relative mt-4 h-[250px] w-full select-none">
        <svg className="h-full w-full overflow-visible" viewBox="0 0 1100 245" preserveAspectRatio="none">
          <defs>
            <linearGradient id="cbExpGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f07178" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#f07178" stopOpacity="0.28" />
            </linearGradient>
            <linearGradient id="cbIncArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#68d391" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#68d391" stopOpacity="0" />
            </linearGradient>
          </defs>
          {axis.ticks.map((v, idx) => {
            const y = CHART_BOTTOM - (v / axis.maxVal) * layout.plotH
            const lbl = v === 0 ? "$0k" : `$${Math.round(v / 1000)}k`
            return (
              <g key={v}>
                <line
                  x1={CHART_LEFT}
                  y1={y}
                  x2={CHART_RIGHT}
                  y2={y}
                  stroke="#282c37"
                  strokeDasharray={idx < axis.ticks.length - 1 ? "3 3" : undefined}
                />
                <text x="4" y={y + 4} fontSize="11" fontFamily="JetBrains Mono, ui-monospace, monospace" fill="#64748b">
                  {lbl}
                </text>
              </g>
            )
          })}
          {showBars
            ? layout.incPts.map((pt, idx) => {
                const selected = selectedLabel === pt.d.label
                return (
                  <rect
                    key={`${pt.d.label}-bar`}
                    className="combo-bar-anim"
                    x={pt.x - pt.barW / 2}
                    y={pt.expY}
                    width={pt.barW}
                    height={pt.expH}
                    rx="4"
                    fill="url(#cbExpGrad)"
                    stroke={selected ? "#e59960" : "#f07178"}
                    strokeWidth={selected ? 2 : 1}
                    style={{ animationDelay: `${idx * 30}ms` }}
                  />
                )
              })
            : null}
          {layout.incPts.map((pt) => (
            <text
              key={`${pt.d.label}-lbl`}
              role="button"
              tabIndex={0}
              aria-label={`Show expenses for ${comboMonthTitle(pt.d.label)}`}
              x={pt.x}
              y="232"
              textAnchor="middle"
              fontSize="11"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
              fill={selectedLabel === pt.d.label ? "#e2e8f0" : "#64748b"}
              className="cursor-pointer"
              onClick={() => onSelectMonth?.(pt.d.label)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault()
                  onSelectMonth?.(pt.d.label)
                }
              }}
            >
              {pt.d.label}
            </text>
          ))}
          {showLine && layout.incPts.length ? (
            <>
              <path d={layout.area} fill="url(#cbIncArea)" />
              <path className="svg-draw-line" d={layout.curve} fill="none" stroke="#68d391" strokeWidth="2.6" strokeLinecap="round" />
              {layout.incPts.map((pt) => (
                <circle key={`${pt.d.label}-dot`} cx={pt.x} cy={pt.y} r="3.8" fill="#16181d" stroke="#68d391" strokeWidth="2" />
              ))}
            </>
          ) : null}
          {hovered ? (
            <line x1={hovered.x} x2={hovered.x} y1={CHART_TOP} y2={CHART_BOTTOM} stroke="#3a4050" strokeWidth="1.2" strokeDasharray="3 3" />
          ) : null}
          <rect
            id="combo-hit-rect"
            x={CHART_LEFT}
            y={CHART_TOP}
            width={layout.plotW}
            height={layout.plotH}
            fill="transparent"
            className={onSelectMonth ? "cursor-pointer" : "cursor-crosshair"}
            onMouseMove={(e) => showAt(e.clientX)}
            onMouseLeave={() => setHover(null)}
            onClick={(e) => selectAt(e.clientX)}
            onTouchStart={(e) => {
              const touch = e.touches[0]
              if (touch) showAt(touch.clientX)
            }}
            onTouchMove={(e) => {
              const touch = e.touches[0]
              if (touch) showAt(touch.clientX)
            }}
            onTouchEnd={(e) => {
              const touch = e.changedTouches[0]
              if (touch) selectAt(touch.clientX)
            }}
          />
        </svg>
        {hovered && hover ? (
          <div
            className="pointer-events-none absolute z-30 min-w-[215px] rounded-xl border border-strong bg-chrome/95 p-3 text-xs shadow-2xl backdrop-blur-md"
            style={{ top: 8, left: hover.leftPx }}
          >
            <div className="mb-2 border-b border-subtle pb-1.5 font-mono text-[11px] text-[#94a3b8]">{comboMonthTitle(hovered.d.label)}</div>
            <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-[#e2e8f0]"><span className="h-2 w-2 rounded-full bg-accent-green" />Income</span>
                <span className="font-semibold text-accent-green">{formatHkdInt(hovered.d.income)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-[#e2e8f0]"><span className="h-2.5 w-2.5 rounded-xs bg-accent-red" />Expense</span>
                <span className="font-semibold text-accent-red">{formatHkdInt(hovered.d.expense)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-subtle pt-1">
                <span className="text-[#94a3b8]">Net Surplus</span>
                <span className="font-semibold text-white">{formatComboNet(net)}</span>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
