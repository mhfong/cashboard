import { useEffect, useMemo, useRef, useState } from "react"
import { CycleToggle } from "@/components/os/CycleToggle.tsx"
import { comboAxis, comboSeries, smoothCurvePath } from "@/os/logic.ts"
import { comboMonthTitle, comboXAxisLayout, formatChartAxisTick, formatComboNet, formatHkdInt } from "@/os/format.ts"
import type { ComboRange, MonthlyPoint } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

const PLOT_W = 1000
const SVG_H = 215
const CHART_TOP = 16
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
  todayISO,
  goalExpense,
  limitExpense,
  forecastPoints,
  showForecast,
  onToggleForecast,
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
  todayISO?: string
  goalExpense?: number
  limitExpense?: number
  forecastPoints?: MonthlyPoint[]
  showForecast?: boolean
  onToggleForecast?: () => void
}) {
  const histData = comboSeries(series, range, todayISO)
  const futureData = useMemo(
    () => (showForecast && forecastPoints?.length ? forecastPoints : []),
    [forecastPoints, showForecast]
  )
  const data = useMemo(
    () => [...histData, ...futureData],
    [futureData, histData]
  )
  const histCount = histData.length
  const containerRef = useRef<HTMLDivElement>(null)
  const plotRef = useRef<HTMLDivElement>(null)
  const [plotWidth, setPlotWidth] = useState(0)
  const [containerWidth, setContainerWidth] = useState(0)
  const [hover, setHover] = useState<{ idx: number; leftPx: number } | null>(null)
  const axis = useMemo(() => {
    const peak = Math.max(
      0,
      limitExpense ?? 0,
      goalExpense ?? 0,
      ...data.map((point) => Math.max(point.income, point.expense))
    )
    return comboAxis(peak)
  }, [data, goalExpense, limitExpense])

  useEffect(() => {
    const el = plotRef.current
    if (!el) return
    const sync = () => {
      const next = Math.round(el.getBoundingClientRect().width)
      if (next > 0) setPlotWidth((prev) => (prev === next ? prev : next))
      const cNext = Math.round(containerRef.current?.getBoundingClientRect().width ?? 0)
      if (cNext > 0) setContainerWidth((prev) => (prev === cNext ? prev : cNext))
    }
    sync()
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", sync)
      return () => window.removeEventListener("resize", sync)
    }
    const observer = new ResizeObserver(sync)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const xAxis = useMemo(
    () =>
      comboXAxisLayout(
        data.map((d) => d.label),
        plotWidth
      ),
    [data, plotWidth]
  )

  const layout = useMemo(() => {
    const plotW = PLOT_W
    const plotH = CHART_BOTTOM - CHART_TOP
    const slotW = plotW / Math.max(1, data.length)
    const barW = Math.min(34, Math.max(14, slotW * 0.42))
    const incPts = data.map((d, idx) => {
      const cx = slotW * idx + slotW / 2
      const expH = Math.max(2, (d.expense / axis.maxVal) * plotH)
      const expY = CHART_BOTTOM - expH
      const incY = CHART_BOTTOM - (d.income / axis.maxVal) * plotH
      return {
        x: +cx.toFixed(1),
        y: +incY.toFixed(1),
        expH: +expH.toFixed(1),
        expY: +expY.toFixed(1),
        barW: +barW.toFixed(1),
        isForecast: idx >= histCount,
        d,
      }
    })
    const histLinePts = incPts.slice(0, histCount)
    const futureLinePts = histCount > 0 ? incPts.slice(Math.max(0, histCount - 1)) : incPts
    const curve = smoothCurvePath(histLinePts)
    const forecastCurve = futureData.length > 0 ? smoothCurvePath(futureLinePts) : ""
    const area = histLinePts.length
      ? `${curve} L ${histLinePts[histLinePts.length - 1]?.x} ${CHART_BOTTOM} L ${histLinePts[0]?.x} ${CHART_BOTTOM} Z`
      : ""
    const forecastDividerX = futureData.length > 0 && histCount > 0 ? +(slotW * histCount).toFixed(1) : null
    const goalY = goalExpense && goalExpense > 0 ? +(CHART_BOTTOM - (goalExpense / axis.maxVal) * plotH).toFixed(1) : null
    const limitY = limitExpense && limitExpense > 0 ? +(CHART_BOTTOM - (limitExpense / axis.maxVal) * plotH).toFixed(1) : null
    return { plotW, plotH, incPts, curve, forecastCurve, area, barW, forecastDividerX, goalY, limitY }
  }, [axis.maxVal, data, futureData.length, goalExpense, histCount, limitExpense])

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
    if (idx == null || idx >= histCount) return
    const label = layout.incPts[idx]?.d.label
    if (label) onSelectMonth?.(label)
  }

  const selectedIdx = useMemo(() => {
    if (!layout.incPts.length) return -1
    if (selectedLabel) {
      const match = layout.incPts.findIndex((pt) => pt.d.label === selectedLabel)
      if (match >= 0) return match
    }
    return Math.max(0, Math.min(layout.incPts.length - 1, histCount - 1))
  }, [histCount, layout.incPts, selectedLabel])

  const hovered = hover ? layout.incPts[hover.idx] : (selectedIdx >= 0 ? layout.incPts[selectedIdx] : null)
  const bubbleLeftPx = useMemo(() => {
    if (hover) return hover.leftPx
    if (!hovered || plotWidth <= 0) return 12
    const containerW = containerWidth || plotWidth
    const plotOffset = Math.max(0, containerW - plotWidth)
    const ptScreenX = plotOffset + (hovered.x / PLOT_W) * plotWidth
    if (hovered.x > PLOT_W * 0.55) {
      return Math.max(12, ptScreenX - 230)
    }
    return Math.min(Math.max(12, containerW - 220), ptScreenX + 14)
  }, [containerWidth, hover, hovered, plotWidth])
  const net = hovered ? hovered.d.income - hovered.d.expense : 0

  return (
    <section className="init-reveal saas-card p-3.5 sm:p-5" style={{ animationDelay: "0.38s" }}>
      <div className="flex flex-col justify-between gap-3 border-b border-subtle pb-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-sm font-semibold text-white">Monthly Income vs. Expense</h2>
          <p className="mt-0.5 text-xs text-[#64748b]">Coral Red monthly expense bars paired with Mint Green income curve</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CycleToggle
            value={range}
            options={[
              { value: "YTD", label: "YTD", toneClass: "font-semibold text-accent-orange" },
              { value: "ALL", label: "All Time", toneClass: "font-semibold text-accent-orange" },
            ]}
            ariaLabel="Chart date range"
            className="font-mono"
            onChange={onRange}
          />
          <button
            type="button"
            className={cn("inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-white", !showBars && "opacity-40")}
            onClick={onToggleBars}
          >
            <span className="h-2.5 w-2.5 rounded-xs bg-accent-red" />Expense
          </button>
          <button
            type="button"
            className={cn("inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-white", !showLine && "opacity-40")}
            onClick={onToggleLine}
          >
            <span className="h-0.5 w-3 bg-accent-green" />Income
          </button>
          {onToggleForecast ? (
            <button
              type="button"
              aria-pressed={Boolean(showForecast)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition-colors",
                showForecast
                  ? "border-accent-orange/60 bg-accent-orange/15 text-accent-orange"
                  : "border-subtle bg-surface text-[#94a3b8] hover:border-strong hover:text-white"
              )}
              onClick={onToggleForecast}
            >
              <span>+3M Forecast</span>
            </button>
          ) : null}
        </div>
      </div>
      <div ref={containerRef} className="relative mt-4 w-full select-none">
        {xAxis.yearRuns.length > 0 ? (
          <div className="mb-1 flex items-center gap-1.5 sm:gap-2">
            <div className="w-8 shrink-0 text-right font-mono text-[9px] text-[#64748b] uppercase sm:w-11 sm:text-[10px]">Year</div>
            <div className="flex min-w-0 flex-1 items-center">
              {xAxis.yearRuns.map((run, idx) => (
                <div
                  key={`${run.year}-${run.startIndex}`}
                  style={{ width: `${(run.count / Math.max(1, data.length)) * 100}%` }}
                  className={cn(
                    "truncate font-mono text-[10px] font-semibold leading-none text-[#94a3b8] sm:text-[11px]",
                    idx > 0 && "border-l border-subtle pl-1.5"
                  )}
                >
                  {run.display}
                </div>
              ))}
            </div>
          </div>
        ) : null}
        <div className="flex items-start gap-1.5 sm:gap-2">
          <div className="relative h-[220px] w-8 shrink-0 sm:w-11">
            {axis.ticks.map((v) => {
              const y = CHART_BOTTOM - (v / axis.maxVal) * layout.plotH
              const topPct = (y / SVG_H) * 100
              return (
                <span
                  key={v}
                  style={{ top: `${topPct}%` }}
                  className="absolute right-0 -translate-y-1/2 font-mono text-[10px] leading-none whitespace-nowrap text-[#64748b] tabular-nums sm:text-[11px]"
                >
                  {formatChartAxisTick(v)}
                </span>
              )
            })}
          </div>
          <div ref={plotRef} className="min-w-0 flex-1">
            <div className="relative h-[220px] w-full">
              <svg className="h-full w-full overflow-visible" viewBox={`0 0 ${PLOT_W} ${SVG_H}`} preserveAspectRatio="none">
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
                  return (
                    <line
                      key={v}
                      x1={0}
                      y1={y}
                      x2={PLOT_W}
                      y2={y}
                      stroke="#282c37"
                      strokeDasharray={idx < axis.ticks.length - 1 ? "3 3" : undefined}
                    />
                  )
                })}
                {layout.goalY !== null ? (
                  <line
                    x1={0}
                    y1={layout.goalY}
                    x2={PLOT_W}
                    y2={layout.goalY}
                    stroke="#e59960"
                    strokeOpacity="0.55"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                  />
                ) : null}
                {layout.limitY !== null && layout.limitY !== layout.goalY ? (
                  <line
                    x1={0}
                    y1={layout.limitY}
                    x2={PLOT_W}
                    y2={layout.limitY}
                    stroke="#f07178"
                    strokeOpacity="0.45"
                    strokeWidth="1.2"
                    strokeDasharray="3 4"
                  />
                ) : null}
                {layout.forecastDividerX !== null ? (
                  <line
                    x1={layout.forecastDividerX}
                    y1={CHART_TOP}
                    x2={layout.forecastDividerX}
                    y2={CHART_BOTTOM}
                    stroke="#e59960"
                    strokeOpacity="0.45"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                ) : null}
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
                          fill={pt.isForecast ? "rgba(240, 113, 120, 0.14)" : "url(#cbExpGrad)"}
                          stroke={selected ? "#e59960" : "#f07178"}
                          strokeWidth={selected ? 2 : 1}
                          strokeDasharray={pt.isForecast ? "3 3" : undefined}
                          style={{ animationDelay: `${idx * 30}ms` }}
                        />
                      )
                    })
                  : null}
                {showLine && layout.incPts.length ? (
                  <>
                    <path d={layout.area} fill="url(#cbIncArea)" />
                    <path className="svg-draw-line" d={layout.curve} fill="none" stroke="#68d391" strokeWidth="2.6" strokeLinecap="round" />
                    {layout.forecastCurve ? (
                      <path d={layout.forecastCurve} fill="none" stroke="#68d391" strokeOpacity="0.7" strokeWidth="2.2" strokeDasharray="4 4" strokeLinecap="round" />
                    ) : null}
                    {layout.incPts.map((pt) => (
                      <circle
                        key={`${pt.d.label}-dot`}
                        cx={pt.x}
                        cy={pt.y}
                        r={pt.isForecast ? "3.2" : "3.8"}
                        fill="#16181d"
                        stroke="#68d391"
                        strokeOpacity={pt.isForecast ? 0.75 : 1}
                        strokeWidth="2"
                      />
                    ))}
                  </>
                ) : null}
                {hovered ? (
                  <line x1={hovered.x} x2={hovered.x} y1={CHART_TOP} y2={CHART_BOTTOM} stroke="#3a4050" strokeWidth="1.2" strokeDasharray="3 3" />
                ) : null}
                <rect
                  id="combo-hit-rect"
                  x={0}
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
            </div>
            <div className="relative mt-1.5 h-5 w-full">
              {layout.incPts.map((pt, idx) => (
                <button
                  key={`${pt.d.label}-lbl`}
                  type="button"
                  disabled={pt.isForecast}
                  aria-label={pt.isForecast ? `Forecast ${comboMonthTitle(pt.d.label)}` : `Show expenses for ${comboMonthTitle(pt.d.label)}`}
                  style={{ left: `${(pt.x / PLOT_W) * 100}%` }}
                  className={cn(
                    "absolute top-0 -translate-x-1/2 whitespace-nowrap font-mono leading-none tabular-nums sm:text-[11px]",
                    pt.isForecast ? "cursor-default text-accent-orange/75" : "cursor-pointer",
                    xAxis.mode === "digit" ? "text-[11px]" : "text-[10px]",
                    !pt.isForecast && (selectedLabel === pt.d.label ? "font-semibold text-[#e2e8f0]" : "text-[#64748b] hover:text-[#94a3b8]")
                  )}
                  onClick={() => {
                    if (!pt.isForecast) onSelectMonth?.(pt.d.label)
                  }}
                >
                  {xAxis.tickLabels[idx] ?? pt.d.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        {hovered ? (
          <div
            className="pointer-events-none absolute z-30 min-w-[215px] rounded-xl border border-strong bg-chrome/95 p-3 text-xs shadow-2xl backdrop-blur-md"
            style={{ top: 8, left: bubbleLeftPx }}
          >
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-subtle pb-1.5 font-mono text-[11px] text-[#94a3b8]">
              <span>{comboMonthTitle(hovered.d.label)}</span>
              {hovered.isForecast ? (
                <span className="rounded badge-orange px-1.5 py-0.2 text-[9px]">Forecast</span>
              ) : null}
            </div>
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
