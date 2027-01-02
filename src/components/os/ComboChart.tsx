import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { CycleToggle } from "@/components/os/CycleToggle.tsx"
import { comboAxis, comboSeriesWindow, smoothCurvePath } from "@/os/logic.ts"
import { comboMonthTitle, comboXAxisLayout, formatChartAxisTick, formatComboNet, formatHkdInt } from "@/os/format.ts"
import type { ComboRange, MonthlyPoint } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

const PLOT_W = 1000
const SVG_H = 215
const CHART_TOP = 16
const CHART_BOTTOM = 210

export type ComboForecastPoint = MonthlyPoint & {
  bonusIncome?: number
  isBonusMonth?: boolean
  seasonalFactor?: number
}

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
  showForecast = true,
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
  forecastPoints?: ComboForecastPoint[]
  showForecast?: boolean
}) {
  const [windowState, setWindowState] = useState<{ range: ComboRange; offset: number }>({
    range,
    offset: 0,
  })
  const rawOffset = windowState.range === range ? windowState.offset : 0
  const { points: histData, offset: windowOffset, maxOffset } = useMemo(
    () => comboSeriesWindow(series, range, todayISO, rawOffset),
    [range, rawOffset, series, todayISO]
  )
  const canSlide = maxOffset > 0
  const setWindowOffset = (next: number) => {
    const clamped = Math.max(0, Math.min(maxOffset, Math.trunc(next)))
    setWindowState({ range, offset: clamped })
  }

  const futureData = useMemo(
    () => (showForecast && windowOffset === 0 && forecastPoints?.length ? forecastPoints : []),
    [forecastPoints, showForecast, windowOffset]
  )
  const currentOverlay = useMemo(
    () =>
      futureData.length > 0 &&
      histData.length > 0 &&
      futureData[0]?.label === histData[histData.length - 1]?.label
        ? futureData[0]
        : null,
    [futureData, histData]
  )
  const trailingForecast = useMemo(
    () => (currentOverlay ? futureData.slice(1) : futureData),
    [currentOverlay, futureData]
  )
  const data: ComboForecastPoint[] = useMemo(
    () => [...histData, ...trailingForecast],
    [histData, trailingForecast]
  )
  const histCount = histData.length
  const containerRef = useRef<HTMLDivElement>(null)
  const plotRef = useRef<HTMLDivElement>(null)
  const [plotWidth, setPlotWidth] = useState(0)
  const [hover, setHover] = useState<{ idx: number; leftPx: number } | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [dragShiftPx, setDragShiftPx] = useState(0)
  const suppressClickRef = useRef(false)
  const dragCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => () => dragCleanupRef.current?.(), [])
  const axis = useMemo(() => {
    const peak = Math.max(
      0,
      limitExpense ?? 0,
      goalExpense ?? 0,
      currentOverlay?.income ?? 0,
      currentOverlay?.expense ?? 0,
      ...data.map((point) => Math.max(point.income, point.expense))
    )
    return comboAxis(peak)
  }, [currentOverlay, data, goalExpense, limitExpense])

  useEffect(() => {
    const el = plotRef.current
    if (!el) return
    const sync = () => {
      const next = Math.round(el.getBoundingClientRect().width)
      if (next > 0) setPlotWidth((prev) => (prev === next ? prev : next))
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
    let currentOverlayPt: (typeof incPts)[number] | null = null
    if (currentOverlay && histCount > 0) {
      const lastHist = incPts[histCount - 1]!
      const expH = Math.max(2, (currentOverlay.expense / axis.maxVal) * plotH)
      const expY = CHART_BOTTOM - expH
      const incY = CHART_BOTTOM - (currentOverlay.income / axis.maxVal) * plotH
      currentOverlayPt = {
        x: lastHist.x,
        y: +incY.toFixed(1),
        expH: +expH.toFixed(1),
        expY: +expY.toFixed(1),
        barW: +barW.toFixed(1),
        isForecast: true,
        d: currentOverlay,
      }
    }
    const futureLinePts = currentOverlayPt
      ? [
          ...(histCount >= 2 ? [incPts[histCount - 2]!] : []),
          currentOverlayPt,
          ...incPts.slice(histCount),
        ]
      : histCount > 0
        ? incPts.slice(Math.max(0, histCount - 1))
        : incPts
    const curve = smoothCurvePath(histLinePts)
    const forecastCurve = futureData.length > 0 ? smoothCurvePath(futureLinePts) : ""
    const area = histLinePts.length
      ? `${curve} L ${histLinePts[histLinePts.length - 1]?.x} ${CHART_BOTTOM} L ${histLinePts[0]?.x} ${CHART_BOTTOM} Z`
      : ""
    const goalY = goalExpense && goalExpense > 0 ? +(CHART_BOTTOM - (goalExpense / axis.maxVal) * plotH).toFixed(1) : null
    const limitY = limitExpense && limitExpense > 0 ? +(CHART_BOTTOM - (limitExpense / axis.maxVal) * plotH).toFixed(1) : null
    return { plotW, plotH, incPts, currentOverlayPt, curve, forecastCurve, area, barW, goalY, limitY }
  }, [axis.maxVal, currentOverlay, data, futureData.length, goalExpense, histCount, limitExpense])

  function indexAt(clientX: number) {
    const container = containerRef.current
    if (!container || !layout.incPts.length) return null
    const rect = container.querySelector("#combo-hit-rect")?.getBoundingClientRect()
    if (!rect?.width) return null
    const relX = Math.max(0, Math.min(rect.width - 1, clientX - rect.left))
    return Math.min(layout.incPts.length - 1, Math.floor((relX / rect.width) * layout.incPts.length))
  }

  function showAt(clientX: number) {
    if (isDragging) return
    const idx = indexAt(clientX)
    if (idx == null) return
    const container = containerRef.current
    if (!container) return
    const cRect = container.getBoundingClientRect()
    const leftPx = Math.min(cRect.width - 220, Math.max(12, clientX - cRect.left + 14))
    setHover({ idx, leftPx })
  }

  function selectAt(clientX: number) {
    if (suppressClickRef.current) return
    const idx = indexAt(clientX)
    if (idx == null || idx >= histCount) return
    const label = layout.incPts[idx]?.d.label
    if (label) onSelectMonth?.(label)
  }

  function startDragSlide(startX: number, startY: number) {
    if (!canSlide) return
    dragCleanupRef.current?.()
    const startOffset = windowOffset
    const stepPx =
      range === "12M"
        ? Math.max(24, (plotWidth || 600) / Math.max(1, histCount))
        : 56
    let started = false
    let latestOffset = startOffset

    const onMove = (event: PointerEvent) => {
      const dx = event.clientX - startX
      const dy = event.clientY - startY
      if (!started) {
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return
        started = true
        suppressClickRef.current = true
        setIsDragging(true)
        setHover(null)
      }
      const deltaSteps = Math.round(dx / stepPx)
      const nextOffset = Math.max(0, Math.min(maxOffset, startOffset + deltaSteps))
      if (nextOffset !== latestOffset) {
        latestOffset = nextOffset
        setWindowState({ range, offset: nextOffset })
      }
      const residual = dx - (latestOffset - startOffset) * stepPx
      setDragShiftPx(Math.max(-14, Math.min(14, Math.round(residual * 0.28))))
    }

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onEnd)
      window.removeEventListener("pointercancel", onEnd)
      dragCleanupRef.current = null
    }

    const onEnd = () => {
      cleanup()
      setIsDragging(false)
      setDragShiftPx(0)
      if (started) {
        window.setTimeout(() => {
          suppressClickRef.current = false
        }, 40)
      }
    }

    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onEnd)
    window.addEventListener("pointercancel", onEnd)
    dragCleanupRef.current = cleanup
  }

  const windowRangeLabel = useMemo(() => {
    if (!histData.length) return ""
    const first = histData[0]!.label
    const last = histData[histData.length - 1]!.label
    if (first === last) return comboMonthTitle(first)
    return `${comboMonthTitle(first)} – ${comboMonthTitle(last)}`
  }, [histData])

  const hovered = !isDragging && hover ? layout.incPts[hover.idx] : null
  const net = hovered ? hovered.d.income - hovered.d.expense : 0

  return (
    <section className="init-reveal saas-card card-tone-orange p-3.5 sm:p-5" style={{ animationDelay: "0.38s" }}>
      <div className="flex flex-col justify-between gap-3 border-b border-subtle pb-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-sm font-semibold text-ink">Monthly Income vs. Expense</h2>
          {layout.goalY !== null || (layout.limitY !== null && layout.limitY !== layout.goalY) || (showForecast && futureData.length > 0) ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-ink-secondary">
              {layout.goalY !== null && goalExpense ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 border-t-[1.5px] border-dashed border-accent-orange" />
                  <span>Goal {formatHkdInt(goalExpense)}</span>
                </span>
              ) : null}
              {layout.limitY !== null && layout.limitY !== layout.goalY && limitExpense ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 border-t-[1.5px] border-dashed border-accent-red" />
                  <span>Limit {formatHkdInt(limitExpense)}</span>
                </span>
              ) : null}
              {showForecast && futureData.length > 0 ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 border-t-[1.5px] border-dashed border-accent-green/80" />
                  <span>Forecast</span>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CycleToggle
            value={range}
            options={[
              { value: "12M", label: "Last 12M", toneClass: "font-semibold text-accent-orange" },
              { value: "YTD", label: "YTD", toneClass: "font-semibold text-accent-orange" },
              { value: "ALL", label: "All Time", toneClass: "font-semibold text-accent-orange" },
            ]}
            ariaLabel="Chart date range"
            className="font-mono"
            onChange={onRange}
          />
          <button
            type="button"
            className={cn("inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-ink", !showBars && "opacity-40")}
            onClick={onToggleBars}
          >
            <span className="h-2.5 w-2.5 rounded-xs bg-accent-red" />Expense
          </button>
          <button
            type="button"
            className={cn("inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-ink", !showLine && "opacity-40")}
            onClick={onToggleLine}
          >
            <span className="h-0.5 w-3 bg-accent-green" />Income
          </button>
        </div>
      </div>
      <div ref={containerRef} className="relative mt-4 w-full select-none">
        {xAxis.yearRuns.length > 0 ? (
          <div className="mb-1 flex items-center gap-1.5 sm:gap-2">
            <div className="w-8 shrink-0 text-right font-mono text-[9px] text-ink-subtle uppercase sm:w-11 sm:text-[10px]">Year</div>
            <div className="flex min-w-0 flex-1 items-center">
              {xAxis.yearRuns.map((run, idx) => (
                <div
                  key={`${run.year}-${run.startIndex}`}
                  style={{ width: `${(run.count / Math.max(1, data.length)) * 100}%` }}
                  className={cn(
                    "truncate font-mono text-[10px] font-semibold leading-none text-ink-secondary sm:text-[11px]",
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
                  className="absolute right-0 -translate-y-1/2 font-mono text-[10px] leading-none whitespace-nowrap text-ink-subtle tabular-nums sm:text-[11px]"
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
                    <stop offset="0%" stopColor="var(--accent-red)" stopOpacity="0.88" />
                    <stop offset="55%" stopColor="var(--accent-pink)" stopOpacity="0.48" />
                    <stop offset="100%" stopColor="var(--accent-red)" stopOpacity="0.2" />
                  </linearGradient>
                  <linearGradient id="cbIncArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent-green)" stopOpacity="0.24" />
                    <stop offset="65%" stopColor="var(--accent-cyan)" stopOpacity="0.07" />
                    <stop offset="100%" stopColor="var(--accent-green)" stopOpacity="0" />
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
                      stroke="var(--border-subtle)"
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
                    stroke="var(--accent-orange)"
                    strokeOpacity="0.6"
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
                    stroke="var(--accent-red)"
                    strokeOpacity="0.5"
                    strokeWidth="1.2"
                    strokeDasharray="3 4"
                  />
                ) : null}
                {showBars && layout.currentOverlayPt ? (
                  <rect
                    key={`fc-overlay-${layout.currentOverlayPt.d.label}-bar`}
                    x={layout.currentOverlayPt.x - layout.currentOverlayPt.barW / 2}
                    y={layout.currentOverlayPt.expY}
                    width={layout.currentOverlayPt.barW}
                    height={layout.currentOverlayPt.expH}
                    rx="4"
                    fill="color-mix(in srgb, var(--accent-red) 14%, transparent)"
                    stroke="var(--accent-red)"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                ) : null}
                {showBars
                  ? layout.incPts.map((pt, idx) => {
                      const selected = !pt.isForecast && selectedLabel === pt.d.label
                      return (
                        <rect
                          key={`${pt.isForecast ? "fc" : "hist"}-${pt.d.label}-bar`}
                          className="combo-bar-anim"
                          x={pt.x - pt.barW / 2}
                          y={pt.expY}
                          width={pt.barW}
                          height={pt.expH}
                          rx="4"
                          fill={pt.isForecast ? "color-mix(in srgb, var(--accent-red) 14%, transparent)" : "url(#cbExpGrad)"}
                          stroke={selected ? "var(--accent-orange)" : "var(--accent-red)"}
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
                    <path
                      className="svg-draw-line"
                      d={layout.curve}
                      fill="none"
                      stroke="var(--accent-green)"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      style={{ filter: "drop-shadow(0 3px 8px color-mix(in srgb, var(--accent-green) 36%, transparent))" }}
                    />
                    {layout.forecastCurve ? (
                      <path d={layout.forecastCurve} fill="none" stroke="var(--accent-green)" strokeOpacity="0.72" strokeWidth="2.2" strokeDasharray="4 4" strokeLinecap="round" />
                    ) : null}
                    {layout.currentOverlayPt ? (
                      <circle
                        key={`fc-overlay-${layout.currentOverlayPt.d.label}-dot`}
                        cx={layout.currentOverlayPt.x}
                        cy={layout.currentOverlayPt.y}
                        r="3.2"
                        fill="var(--bg-surface)"
                        stroke="var(--accent-green)"
                        strokeOpacity={0.75}
                        strokeWidth="2"
                      />
                    ) : null}
                    {layout.incPts.map((pt) => {
                      const isBonus = pt.isForecast && Boolean(pt.d.isBonusMonth)
                      return (
                        <g key={`${pt.isForecast ? "fc" : "hist"}-${pt.d.label}-dot`}>
                          {isBonus ? (
                            <circle cx={pt.x} cy={pt.y} r="7" fill="var(--accent-gold)" fillOpacity="0.22" />
                          ) : null}
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isBonus ? "4" : pt.isForecast ? "3.2" : "3.8"}
                            fill="var(--bg-surface)"
                            stroke={isBonus ? "var(--accent-gold)" : "var(--accent-green)"}
                            strokeOpacity={isBonus ? 1 : pt.isForecast ? 0.75 : 1}
                            strokeWidth="2"
                          />
                        </g>
                      )
                    })}
                  </>
                ) : null}
                {hovered ? (
                  <line x1={hovered.x} x2={hovered.x} y1={CHART_TOP} y2={CHART_BOTTOM} stroke="var(--border-strong)" strokeWidth="1.2" strokeDasharray="3 3" />
                ) : null}
                <rect
                  id="combo-hit-rect"
                  x={0}
                  y={CHART_TOP}
                  width={layout.plotW}
                  height={layout.plotH}
                  fill="transparent"
                  className={cn(
                    canSlide
                      ? isDragging
                        ? "cursor-grabbing touch-pan-y"
                        : "cursor-grab touch-pan-y"
                      : onSelectMonth
                        ? "cursor-pointer"
                        : "cursor-crosshair"
                  )}
                  onPointerDown={(e) => {
                    if (!canSlide || e.button !== 0) return
                    startDragSlide(e.clientX, e.clientY)
                  }}
                  onMouseMove={(e) => showAt(e.clientX)}
                  onMouseLeave={() => setHover(null)}
                  onClick={(e) => selectAt(e.clientX)}
                  onTouchStart={(e) => {
                    const touch = e.touches[0]
                    if (touch && !canSlide) showAt(touch.clientX)
                  }}
                  onTouchMove={(e) => {
                    const touch = e.touches[0]
                    if (touch && !canSlide) showAt(touch.clientX)
                  }}
                  onTouchEnd={(e) => {
                    const touch = e.changedTouches[0]
                    if (touch && !isDragging) selectAt(touch.clientX)
                  }}
                />
              </svg>
            </div>
            <div
              className="relative mt-1.5 h-5 w-full transition-transform duration-100"
              style={dragShiftPx !== 0 ? { transform: `translateX(${dragShiftPx}px)` } : undefined}
            >
              {layout.incPts.map((pt, idx) => (
                <button
                  key={`${pt.isForecast ? "fc" : "hist"}-${pt.d.label}-lbl`}
                  type="button"
                  disabled={pt.isForecast}
                  aria-label={pt.isForecast ? `Forecast ${comboMonthTitle(pt.d.label)}` : `Show expenses for ${comboMonthTitle(pt.d.label)}`}
                  style={{ left: `${(pt.x / PLOT_W) * 100}%` }}
                  className={cn(
                    "absolute top-0 -translate-x-1/2 whitespace-nowrap font-mono leading-none tabular-nums sm:text-[11px]",
                    pt.isForecast
                      ? pt.d.isBonusMonth
                        ? "cursor-default font-semibold text-accent-gold"
                        : "cursor-default text-accent-orange/80"
                      : "cursor-pointer",
                    xAxis.mode === "digit" ? "text-[11px]" : "text-[10px]",
                    !pt.isForecast && (selectedLabel === pt.d.label ? "font-semibold text-ink" : "text-ink-subtle hover:text-ink-secondary")
                  )}
                  onClick={() => {
                    if (!pt.isForecast) onSelectMonth?.(pt.d.label)
                  }}
                >
                  {pt.isForecast && pt.d.isBonusMonth ? `★ ${xAxis.tickLabels[idx] ?? pt.d.label}` : (xAxis.tickLabels[idx] ?? pt.d.label)}
                </button>
              ))}
            </div>
            {canSlide ? (
              <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-subtle/60 pt-2 font-mono text-[10px] text-ink-secondary">
                <button
                  type="button"
                  disabled={windowOffset >= maxOffset}
                  aria-label="Older month window"
                  title="Older months"
                  onClick={() => setWindowOffset(windowOffset + 1)}
                  className={cn(
                    "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors",
                    windowOffset < maxOffset
                      ? "cursor-pointer border-subtle bg-elevated text-ink hover:border-strong"
                      : "cursor-not-allowed border-subtle/50 bg-surface text-ink-subtle/40"
                  )}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <input
                  type="range"
                  aria-label="Slide month window"
                  min={0}
                  max={maxOffset}
                  step={1}
                  value={maxOffset - windowOffset}
                  onChange={(e) => setWindowOffset(maxOffset - Number(e.target.value))}
                  className="h-1.5 min-w-[90px] flex-1 cursor-pointer appearance-none rounded-full bg-elevated accent-[var(--accent-orange)]"
                />
                <button
                  type="button"
                  disabled={windowOffset <= 0}
                  aria-label="Newer month window"
                  title="Newer months"
                  onClick={() => setWindowOffset(windowOffset - 1)}
                  className={cn(
                    "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors",
                    windowOffset > 0
                      ? "cursor-pointer border-subtle bg-elevated text-ink hover:border-strong"
                      : "cursor-not-allowed border-subtle/50 bg-surface text-ink-subtle/40"
                  )}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                <span className="shrink-0 text-[10px] text-ink-subtle tabular-nums">{windowRangeLabel}</span>
                {windowOffset > 0 ? (
                  <button
                    type="button"
                    onClick={() => setWindowOffset(0)}
                    className="shrink-0 cursor-pointer rounded-md border border-accent-orange/45 bg-accent-orange/10 px-2 py-0.5 text-[10px] font-semibold text-accent-orange transition-colors hover:bg-accent-orange/20"
                  >
                    Latest
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        {hovered && hover ? (
          <div
            className="pointer-events-none absolute z-30 min-w-[215px] rounded-xl border border-strong bg-surface/95 p-3 text-xs shadow-2xl backdrop-blur-md"
            style={{ top: 8, left: hover.leftPx }}
          >
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-subtle pb-1.5 font-mono text-[11px] text-ink-secondary">
              <span>{comboMonthTitle(hovered.d.label)}</span>
              {hovered.isForecast ? (
                hovered.d.isBonusMonth && hovered.d.bonusIncome ? (
                  <span className="rounded badge-gold px-1.5 py-0.2 text-[9px]">★ Bonus +{formatHkdInt(hovered.d.bonusIncome)}</span>
                ) : (
                  <span className="rounded badge-orange px-1.5 py-0.2 text-[9px]">Forecast</span>
                )
              ) : null}
            </div>
            <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-ink-body"><span className="h-2 w-2 rounded-full bg-accent-green" />Income</span>
                <span className="font-semibold text-accent-green">{formatHkdInt(hovered.d.income)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-ink-body"><span className="h-2.5 w-2.5 rounded-xs bg-accent-red" />Expense</span>
                <span className="font-semibold text-accent-red">{formatHkdInt(hovered.d.expense)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-subtle pt-1">
                <span className="text-ink-secondary">Net Surplus</span>
                <span className="font-semibold text-ink">{formatComboNet(net)}</span>
              </div>
              {hovered.isForecast && hovered.d.seasonalFactor !== undefined && Math.abs(hovered.d.seasonalFactor - 1) >= 0.02 ? (
                <div className="flex items-center justify-between gap-2 text-[10px] text-ink-secondary">
                  <span>Behaviour Spend</span>
                  <span className="text-ink-soft">
                    Seasonal {hovered.d.seasonalFactor > 1 ? "+" : ""}{Math.round((hovered.d.seasonalFactor - 1) * 100)}%
                  </span>
                </div>
              ) : null}
              {!hovered.isForecast && currentOverlay && hovered.d.label === currentOverlay.label ? (
                <div className="mt-1 space-y-1 border-t border-subtle pt-1.5 text-[10px]">
                  <div className="flex items-center justify-between gap-2 text-accent-orange">
                    <span>Forecast EOM</span>
                    <span>{formatComboNet(currentOverlay.income - currentOverlay.expense)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-ink-secondary">
                    <span>Inc {formatHkdInt(currentOverlay.income)}</span>
                    <span>Exp {formatHkdInt(currentOverlay.expense)}</span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
