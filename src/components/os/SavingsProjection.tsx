import { useEffect, useMemo, useRef, useState } from "react"
import { Activity, SlidersHorizontal, Sparkles, TrendingUp } from "lucide-react"
import { CycleToggle } from "@/components/os/CycleToggle.tsx"
import { comboMonthTitle, formatChartAxisTick, formatHkdInt, formatSignedHkdInt } from "@/os/format.ts"
import { smoothCurvePath } from "@/os/logic.ts"
import { useOs } from "@/os/store.tsx"
import type { ProjectionBasis, ProjectionHorizon } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

const PLOT_W = 1000
const SVG_H = 210
const CHART_TOP = 16
const CHART_BOTTOM = 196

function projectionAxis(minRaw: number, maxRaw: number) {
  const minVal = minRaw < 0 ? Math.floor(minRaw / 10000) * 10000 : 0
  const maxVal = Math.max(20000, Math.ceil(maxRaw / 10000) * 10000)
  const span = Math.max(10000, maxVal - minVal)
  const ticks = [
    maxVal,
    minVal + span * 0.75,
    minVal + span * 0.5,
    minVal + span * 0.25,
    minVal,
  ]
  return { minVal, maxVal, span, ticks }
}

export function SavingsProjection() {
  const os = useOs()
  const proj = os.projection
  const { budgetPlan, setBudgetPlan } = os
  const containerRef = useRef<HTMLDivElement>(null)
  const plotRef = useRef<HTMLDivElement>(null)
  const [plotWidth, setPlotWidth] = useState(0)
  const [hover, setHover] = useState<{ idx: number; leftPx: number } | null>(null)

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

  const axis = useMemo(() => {
    let minV = 0
    let maxV = 0
    for (const pt of proj.points) {
      minV = Math.min(minV, pt.goalValue, pt.avgValue, pt.limitValue)
      maxV = Math.max(maxV, pt.goalValue, pt.avgValue, pt.limitValue)
    }
    return projectionAxis(minV, maxV)
  }, [proj.points])

  const layout = useMemo(() => {
    const plotH = CHART_BOTTOM - CHART_TOP
    const count = Math.max(1, proj.points.length)
    const mapY = (v: number) =>
      CHART_BOTTOM - ((v - axis.minVal) / axis.span) * plotH
    const zeroY = mapY(0)

    const goalPts = proj.points.map((pt, i) => ({
      x: +(count > 1 ? (i / (count - 1)) * PLOT_W : PLOT_W / 2).toFixed(1),
      y: +mapY(pt.goalValue).toFixed(1),
      pt,
    }))
    const avgPts = proj.points.map((pt, i) => ({
      x: +(count > 1 ? (i / (count - 1)) * PLOT_W : PLOT_W / 2).toFixed(1),
      y: +mapY(pt.avgValue).toFixed(1),
      pt,
    }))
    const limitPts = proj.points.map((pt, i) => ({
      x: +(count > 1 ? (i / (count - 1)) * PLOT_W : PLOT_W / 2).toFixed(1),
      y: +mapY(pt.limitValue).toFixed(1),
      pt,
    }))

    const goalCurve = smoothCurvePath(goalPts)
    const avgCurve = smoothCurvePath(avgPts)
    const limitCurve = smoothCurvePath(limitPts)

    const bandPath =
      goalPts.length && limitPts.length
        ? `${goalCurve} L ${limitPts
            .slice()
            .reverse()
            .map((p) => `${p.x} ${p.y}`)
            .join(" L ")} Z`
        : ""

    return { plotH, zeroY, goalPts, avgPts, limitPts, goalCurve, avgCurve, limitCurve, bandPath }
  }, [axis.minVal, axis.span, proj.points])

  function scrubAt(clientX: number) {
    const container = containerRef.current
    if (!container || !layout.goalPts.length) return
    const rect = container.querySelector("#proj-hit-rect")?.getBoundingClientRect()
    if (!rect?.width) return
    const relX = Math.max(0, Math.min(rect.width, clientX - rect.left))
    const idx = Math.min(
      layout.goalPts.length - 1,
      Math.round((relX / rect.width) * (layout.goalPts.length - 1))
    )
    const cRect = container.getBoundingClientRect()
    const leftPx = Math.min(cRect.width - 235, Math.max(12, clientX - cRect.left + 14))
    setHover({ idx, leftPx })
  }

  const lastPt = proj.points[proj.points.length - 1]
  const goalEnd = lastPt?.goalValue ?? 0
  const avgEnd = lastPt?.avgValue ?? 0
  const limitEnd = lastPt?.limitValue ?? 0
  const deltaVsAvg = Math.round((goalEnd - avgEnd) * 100) / 100
  const hasNegative = axis.minVal < 0
  const hovered = hover ? proj.points[hover.idx] : null
  const hoveredX = hover ? layout.goalPts[hover.idx]?.x ?? 0 : 0
  const compactLabels = plotWidth > 0 && plotWidth < 460 && proj.points.length > 7
  const beh = proj.expenseBehavior
  const bonusListLabel = proj.detectedBonusMonths
    .map((b) => `${b.monthShort} (+${formatHkdInt(b.bonusExtra)})`)
    .join(" · ")

  return (
    <section
      aria-label="Savings and Expense Projection"
      className="init-reveal saas-card card-tone-green space-y-4 p-3.5 sm:p-5"
      style={{ animationDelay: "0.48s" }}
    >
      <div className="flex flex-col justify-between gap-3 border-b border-subtle pb-3.5 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-accent-green" />
            <h2 className="text-sm font-semibold text-ink">Savings & Expense Projection</h2>
          </div>
          <p className="mt-0.5 text-xs text-ink-subtle">
            Multi-scenario trajectory from your fixed baseline, category goals & limits
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
          <CycleToggle
            value={String(budgetPlan.horizonMonths) as "3" | "6" | "12"}
            options={[
              { value: "3", label: "3M", toneClass: "font-semibold text-accent-orange" },
              { value: "6", label: "6M", toneClass: "font-semibold text-accent-orange" },
              { value: "12", label: "12M", toneClass: "font-semibold text-accent-orange" },
            ]}
            ariaLabel="Projection horizon"
            className="font-mono"
            onChange={(val) =>
              setBudgetPlan({
                ...budgetPlan,
                horizonMonths: Number(val) as ProjectionHorizon,
              })
            }
          />
          <CycleToggle
            value={budgetPlan.basis}
            options={[
              { value: "savings", label: "New Savings", toneClass: "font-semibold text-accent-green" },
              { value: "cash", label: "Cash Balance", toneClass: "font-semibold text-accent-blue" },
            ]}
            ariaLabel="Projection basis"
            onChange={(basis: ProjectionBasis) =>
              setBudgetPlan({
                ...budgetPlan,
                basis,
              })
            }
          />
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-subtle bg-surface px-2.5 py-1.5 font-mono text-[11px] font-medium text-ink-soft transition-colors hover:border-strong hover:bg-elevated hover:text-ink"
            onClick={() => os.setBudgetModal({})}
          >
            <SlidersHorizontal className="h-3 w-3 text-accent-orange" />
            <span>Adjust Plan</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <div
          className="premium-well rounded-xl border border-subtle p-3"
          style={{ ["--well-glow" as string]: "rgba(229, 153, 96, 0.1)" }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-ink-secondary">
            <span>Projected Monthly Expense</span>
            <span
              className={cn(
                "rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold",
                proj.eomPaceStatus === "crit"
                  ? "badge-red"
                  : proj.eomPaceStatus === "warn"
                    ? "badge-amber"
                    : "badge-green"
              )}
            >
              Pace {formatHkdInt(proj.eomPaceExpense)}
            </span>
          </div>
          <div className="mt-1.5 font-mono text-lg font-semibold text-accent-red tabular-nums sm:text-xl">
            {formatHkdInt(proj.totalGoalExpense)}
          </div>
          <div className="mt-1 font-mono text-[10px] text-ink-subtle tabular-nums">
            Fixed {formatHkdInt(proj.totalFixedExpense)} + Flex {formatHkdInt(proj.totalFlexGoal)} · Cap {formatHkdInt(proj.totalLimitExpense)}
          </div>
        </div>

        <div
          className="premium-well rounded-xl border border-subtle p-3"
          style={{ ["--well-glow" as string]: "rgba(104, 211, 145, 0.11)" }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-ink-secondary">
            <span>Projected Monthly Saving</span>
            <span
              className={cn(
                "rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums",
                proj.projectedMonthlySavingGoal >= 0 ? "badge-green" : "badge-red"
              )}
            >
              {proj.savingRateGoalPct}% rate
            </span>
          </div>
          <div
            className={cn(
              "mt-1.5 font-mono text-lg font-semibold tabular-nums sm:text-xl",
              proj.projectedMonthlySavingGoal >= 0 ? "text-accent-green" : "text-accent-red"
            )}
          >
            {formatSignedHkdInt(proj.projectedMonthlySavingGoal)}
          </div>
          <div
            className={cn(
              "mt-1 font-mono text-[10px] tabular-nums",
              proj.minMonthlySaving !== null && !proj.meetsMinSavingAtLimit
                ? "text-accent-red"
                : "text-ink-subtle"
            )}
          >
            {proj.minMonthlySaving !== null ? (
              proj.meetsMinSavingAtLimit ? (
                <>Min floor: {formatHkdInt(proj.minMonthlySaving)}/mo · Limit: {formatSignedHkdInt(proj.projectedMonthlySavingLimit)}</>
              ) : (
                <>Limit {formatSignedHkdInt(proj.projectedMonthlySavingLimit)} &lt; Min {formatHkdInt(proj.minMonthlySaving)}/mo</>
              )
            ) : (
              <>Limit worst: {formatSignedHkdInt(proj.projectedMonthlySavingLimit)}/mo</>
            )}
          </div>
        </div>

        <div
          className="premium-well rounded-xl border border-subtle p-3"
          style={{ ["--well-glow" as string]: "rgba(118, 185, 240, 0.11)" }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-ink-secondary">
            <span>
              {budgetPlan.horizonMonths}M {budgetPlan.basis === "cash" ? "Cash Forecast" : "Cumulative Saving"}
            </span>
            <span
              className={cn(
                "rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums",
                deltaVsAvg >= 0 ? "badge-green" : "badge-amber"
              )}
            >
              {deltaVsAvg >= 0 ? "▲" : "▼"} {formatSignedHkdInt(deltaVsAvg)} vs avg
            </span>
          </div>
          <div
            className={cn(
              "mt-1.5 font-mono text-lg font-semibold tabular-nums sm:text-xl",
              goalEnd >= 0 ? "text-accent-green" : "text-accent-red"
            )}
          >
            {budgetPlan.basis === "cash" ? formatHkdInt(goalEnd) : formatSignedHkdInt(goalEnd)}
          </div>
          <div className="mt-1 font-mono text-[10px] text-ink-subtle tabular-nums">
            Limit floor: {budgetPlan.basis === "cash" ? formatHkdInt(limitEnd) : formatSignedHkdInt(limitEnd)}
            {proj.horizonBonusTotal > 0 ? (
              <span className="text-accent-amber"> · Incl. +{formatHkdInt(proj.horizonBonusTotal)} bonus</span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 sm:gap-3" aria-label="Monthly Expense Behaviour and Bonus Outlook">
        <div
          className="premium-well space-y-2.5 rounded-xl border border-subtle p-3"
          style={{ ["--well-glow" as string]: "rgba(167, 139, 250, 0.1)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
              <Activity className="h-3.5 w-3.5 text-accent-purple" />
              <span>Monthly Expense Behaviour</span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[9px] font-semibold">
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 uppercase",
                  beh.consistency === "steady"
                    ? "badge-green"
                    : beh.consistency === "moderate"
                      ? "badge-amber"
                      : "badge-red"
                )}
              >
                {beh.consistency} ({beh.volatilityPct}% CV)
              </span>
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 tabular-nums",
                  beh.trendDirection === "rising"
                    ? "badge-red"
                    : beh.trendDirection === "cooling"
                      ? "badge-green"
                      : "badge-slate"
                )}
              >
                {beh.trendDirection === "rising"
                  ? `▲ +${beh.trendPct}% 3M`
                  : beh.trendDirection === "cooling"
                    ? `▼ ${beh.trendPct}% 3M`
                    : "● Steady 3M"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono text-[10px] tabular-nums sm:grid-cols-3">
            <div className="rounded-lg border border-subtle/75 bg-canvas/70 px-2.5 py-1.5">
              <div className="text-[9px] text-ink-subtle uppercase">Typical Spend</div>
              <div className="mt-0.5 text-xs font-semibold text-ink">{formatHkdInt(beh.medianExpense)}</div>
              <div className="truncate text-[9px] text-ink-muted">
                {formatHkdInt(beh.minExpense)}–{formatHkdInt(beh.maxExpense)}
              </div>
            </div>
            <div className="rounded-lg border border-subtle/75 bg-canvas/70 px-2.5 py-1.5">
              <div className="text-[9px] text-ink-subtle uppercase">Fixed / Flex</div>
              <div className="mt-0.5 text-xs font-semibold text-ink">
                {beh.fixedSharePct}% / {beh.flexSharePct}%
              </div>
              <div className="mt-1 flex h-1 w-full overflow-hidden rounded-full bg-elevated">
                <div className="h-full bg-accent-blue" style={{ width: `${beh.fixedSharePct}%` }} />
                <div className="h-full bg-accent-orange" style={{ width: `${beh.flexSharePct}%` }} />
              </div>
            </div>
            <div className="col-span-2 rounded-lg border border-subtle/75 bg-canvas/70 px-2.5 py-1.5 sm:col-span-1">
              <div className="text-[9px] text-ink-subtle uppercase">Top Flex Driver</div>
              {beh.topFlexCategoryKey && beh.topFlexCategoryName ? (
                <button
                  type="button"
                  onClick={() => os.setBudgetModal({ focusCategoryKey: beh.topFlexCategoryKey! })}
                  className="mt-0.5 block w-full cursor-pointer truncate text-left text-xs font-semibold text-accent-orange hover:underline"
                >
                  {beh.topFlexCategoryName} ({beh.topFlexSharePct}%)
                </button>
              ) : (
                <div className="mt-0.5 text-xs font-semibold text-ink-secondary">—</div>
              )}
              <div className="truncate text-[9px] text-ink-muted">
                {beh.topFlexMonthlyAvg > 0 ? `${formatHkdInt(beh.topFlexMonthlyAvg)}/mo avg` : "No flex history"}
              </div>
            </div>
          </div>
        </div>

        <div
          className="premium-well space-y-2.5 rounded-xl border border-subtle p-3"
          style={{ ["--well-glow" as string]: "rgba(245, 197, 66, 0.11)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
              <Sparkles className="h-3.5 w-3.5 text-accent-amber" />
              <span>Bonus Income &amp; Seasonality</span>
            </div>
            {proj.detectedBonusMonths.length > 0 ? (
              <span className="badge-gold rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums">
                ★ {proj.detectedBonusMonths.map((b) => b.monthShort).join(", ")} Bonus
              </span>
            ) : (
              <span className="badge-slate rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold">
                Regular Base
              </span>
            )}
          </div>

          <div className="space-y-1.5 font-mono text-[10px] tabular-nums">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-subtle/75 bg-canvas/70 px-2.5 py-1.5">
              <span className="text-ink-secondary">Base Monthly Income</span>
              <span className="font-semibold text-accent-green">
                {formatHkdInt(proj.projectedMonthlyIncome)}/mo
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-subtle/75 bg-canvas/70 px-2.5 py-1.5">
              <span className="shrink-0 text-ink-secondary">Prior Bonus Month</span>
              <span
                className={cn(
                  "truncate text-right font-semibold",
                  proj.detectedBonusMonths.length > 0 ? "text-accent-gold" : "text-ink-subtle"
                )}
                title={bonusListLabel || "No bonus spike detected in history"}
              >
                {proj.detectedBonusMonths.length > 0
                  ? proj.horizonBonusTotal > 0
                    ? `${bonusListLabel} · In ${budgetPlan.horizonMonths}M`
                    : `${bonusListLabel} · Outside ${budgetPlan.horizonMonths}M`
                  : "None detected (≥1.35× median)"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[10px] text-ink-muted">
              <span>
                {beh.peakMonthShort
                  ? `Peak spend: ${beh.peakMonthShort} (+${beh.peakMonthDeltaPct}%)`
                  : `Seasonality: balanced (${beh.sampleMonths}m)`}
              </span>
              <span>
                {beh.lowMonthShort ? `Quietest: ${beh.lowMonthShort}` : "Applied to Behaviour Pace"}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div ref={containerRef} className="relative w-full select-none">
        <div className="flex items-start gap-1.5 sm:gap-2">
          <div className="relative h-[210px] w-9 shrink-0 sm:w-12">
            {axis.ticks.map((v) => {
              const y = CHART_BOTTOM - ((v - axis.minVal) / axis.span) * layout.plotH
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
            <div className="relative h-[210px] w-full">
              <svg
                className="h-full w-full overflow-visible"
                viewBox={`0 0 ${PLOT_W} ${SVG_H}`}
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="projBandGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent-green)" stopOpacity="0.18" />
                    <stop offset="55%" stopColor="var(--accent-cyan)" stopOpacity="0.08" />
                    <stop offset="100%" stopColor="var(--accent-amber)" stopOpacity="0.04" />
                  </linearGradient>
                </defs>
                {axis.ticks.map((v, idx) => {
                  const y = CHART_BOTTOM - ((v - axis.minVal) / axis.span) * layout.plotH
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
                {hasNegative ? (
                  <line
                    x1={0}
                    y1={layout.zeroY}
                    x2={PLOT_W}
                    y2={layout.zeroY}
                    stroke="var(--accent-red)"
                    strokeOpacity="0.55"
                    strokeDasharray="4 3"
                  />
                ) : null}
                {layout.goalPts.map((p) =>
                  p.pt.isBonusMonth ? (
                    <line
                      key={`bonus-line-${p.pt.monthKey}`}
                      x1={p.x}
                      x2={p.x}
                      y1={CHART_TOP}
                      y2={CHART_BOTTOM}
                      stroke="var(--accent-gold)"
                      strokeOpacity="0.45"
                      strokeWidth="1.2"
                      strokeDasharray="3 3"
                    />
                  ) : null
                )}
                {layout.bandPath ? <path d={layout.bandPath} fill="url(#projBandGrad)" /> : null}
                {layout.limitCurve ? (
                  <path
                    d={layout.limitCurve}
                    fill="none"
                    stroke={limitEnd < 0 ? "var(--accent-red)" : "var(--accent-amber)"}
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    strokeLinecap="round"
                  />
                ) : null}
                {layout.avgCurve ? (
                  <path
                    d={layout.avgCurve}
                    fill="none"
                    stroke="var(--accent-blue)"
                    strokeWidth="1.9"
                    strokeDasharray="3 4"
                    strokeLinecap="round"
                  />
                ) : null}
                {layout.goalCurve ? (
                  <>
                    <path
                      className="svg-draw-line"
                      d={layout.goalCurve}
                      fill="none"
                      stroke="var(--accent-green)"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      style={{ filter: "drop-shadow(0 3px 8px color-mix(in srgb, var(--accent-green) 36%, transparent))" }}
                    />
                    {layout.goalPts.map((p) => (
                      <g key={p.pt.monthKey}>
                        {p.pt.isBonusMonth ? (
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r="7"
                            fill="var(--accent-gold)"
                            fillOpacity="0.22"
                          />
                        ) : null}
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={p.pt.isBonusMonth ? "4.2" : "3.5"}
                          fill="var(--bg-surface)"
                          stroke={p.pt.isBonusMonth ? "var(--accent-gold)" : "var(--accent-green)"}
                          strokeWidth="2"
                        />
                      </g>
                    ))}
                  </>
                ) : null}
                {hover ? (
                  <line
                    x1={hoveredX}
                    x2={hoveredX}
                    y1={CHART_TOP}
                    y2={CHART_BOTTOM}
                    stroke="var(--border-strong)"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                ) : null}
                <rect
                  id="proj-hit-rect"
                  x={0}
                  y={CHART_TOP}
                  width={PLOT_W}
                  height={layout.plotH}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseMove={(e) => scrubAt(e.clientX)}
                  onMouseLeave={() => setHover(null)}
                  onTouchStart={(e) => {
                    const touch = e.touches[0]
                    if (touch) scrubAt(touch.clientX)
                  }}
                  onTouchMove={(e) => {
                    const touch = e.touches[0]
                    if (touch) scrubAt(touch.clientX)
                  }}
                />
              </svg>
            </div>
            <div className="relative mt-1 h-5 w-full">
              {layout.goalPts.map((p, idx) => {
                if (compactLabels && idx % 2 === 1 && idx !== layout.goalPts.length - 1) return null
                return (
                  <span
                    key={p.pt.monthKey}
                    style={{ left: `${(p.x / PLOT_W) * 100}%` }}
                    className={cn(
                      "absolute top-0 -translate-x-1/2 font-mono text-[10px] leading-none whitespace-nowrap tabular-nums sm:text-[11px]",
                      p.pt.isBonusMonth
                        ? "font-semibold text-accent-gold"
                        : p.pt.isCurrentMonth
                          ? "font-semibold text-accent-orange"
                          : "text-ink-subtle"
                    )}
                  >
                    {p.pt.isBonusMonth ? `★ ${p.pt.label}` : p.pt.label}
                  </span>
                )
              })}
            </div>
          </div>
        </div>

        {hovered && hover ? (
          <div
            className="pointer-events-none absolute z-30 min-w-[220px] rounded-xl border border-strong bg-surface/95 p-3 text-xs shadow-2xl backdrop-blur-md"
            style={{ top: 8, left: hover.leftPx }}
          >
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-subtle pb-1.5 font-mono text-[11px] text-ink-secondary">
              <span>{comboMonthTitle(hovered.label)}</span>
              {hovered.isCurrentMonth ? (
                <span className="rounded badge-orange px-1.5 py-0.2 text-[9px]">EOM Pace</span>
              ) : hovered.isBonusMonth ? (
                <span className="rounded badge-gold px-1.5 py-0.2 text-[9px]">★ Bonus +{formatHkdInt(hovered.bonusIncome)}</span>
              ) : null}
            </div>
            <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-ink-body">
                  <span className="h-2 w-2 rounded-full bg-accent-green" />
                  Goal Plan
                </span>
                <span className="font-semibold text-accent-green">{formatHkdInt(hovered.goalValue)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-ink-body">
                  <span className="h-2 w-2 rounded-full bg-accent-blue" />
                  Behaviour Pace
                </span>
                <span className="font-semibold text-accent-blue">{formatHkdInt(hovered.avgValue)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-ink-body">
                  <span className="h-2 w-2 rounded-full bg-accent-amber" />
                  Limit Cap
                </span>
                <span className="font-semibold text-accent-amber">{formatHkdInt(hovered.limitValue)}</span>
              </div>
              {!hovered.isCurrentMonth ? (
                <div className="flex items-center justify-between gap-4 border-t border-subtle pt-1 text-[10px] text-ink-secondary">
                  <span>Est. Spend (Seasonal)</span>
                  <span className="text-ink-soft">
                    {formatHkdInt(hovered.behaviorExpense)}
                    {Math.abs(hovered.seasonalFactor - 1) >= 0.02
                      ? ` (${hovered.seasonalFactor > 1 ? "+" : ""}${Math.round((hovered.seasonalFactor - 1) * 100)}%)`
                      : ""}
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle/70 pt-3 text-[11px]">
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-ink-secondary">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 bg-accent-green" />
            Goal Plan
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 border-t-2 border-dashed border-accent-blue" />
            Behaviour Pace
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 border-t-2 border-dashed border-accent-amber" />
            Limit Cap
          </span>
          {proj.horizonBonusCount > 0 ? (
            <span className="flex items-center gap-1.5 text-accent-gold">
              <span className="h-2 w-2 rounded-full bg-accent-gold" />
              Bonus Month
            </span>
          ) : null}
        </div>

        {proj.levers.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {proj.levers.map((lever) => (
              <button
                key={lever.categoryKey}
                type="button"
                className={cn(
                  "cursor-pointer rounded-md px-2 py-0.5 font-mono text-[10px] transition-opacity hover:opacity-85",
                  lever.tone === "red"
                    ? "badge-red"
                    : lever.tone === "amber"
                      ? "badge-amber"
                      : "badge-green"
                )}
                onClick={() => os.setBudgetModal({ focusCategoryKey: lever.categoryKey })}
              >
                {lever.title}: {lever.detail}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  )
}
