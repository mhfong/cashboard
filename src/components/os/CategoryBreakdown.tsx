import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router"
import { Check, Eye, EyeOff, SquarePen, Target } from "lucide-react"
import { CycleToggle } from "@/components/os/CycleToggle.tsx"
import {
  computeCategoryRollover,
  evaluateCategoryStatus,
  recentCategoryAvgMap,
  regularFloorByCategory,
  resolveCategoryBudget,
  type CategoryEvaluation,
} from "@/os/budget-plan.ts"
import { formatHkdInt, getShortMonthCode } from "@/os/format.ts"
import { CategoryIcon } from "@/os/BrandMark.tsx"
import { canonicalCategory, categoryMeta, computeTreemapRects, describeDonutArc, monthCategoryIncome, monthCategorySpend } from "@/os/logic.ts"
import { DEFAULT_PIE_HIDDEN_IDS, useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

type PieItem = {
  id: string
  name: string
  categoryKey: string
  value: number
  monthlyAvg: number
  color: string
  badge: string
  evaluation?: CategoryEvaluation
}

function buildDonutSlices(activeItems: PieItem[], totalVal: number) {
  const sorted = activeItems.slice().sort((a, b) => b.value - a.value)
  let angle = 0
  return sorted.map((item) => {
    const sweep = totalVal > 0 ? (item.value / totalVal) * 360 : 0
    const start = angle
    const end = angle + sweep
    const mid = start + sweep / 2
    const rad = ((mid - 90) * Math.PI) / 180
    const path = describeDonutArc(110, 110, 101, 65, start, end, 3.2)
    angle = end
    return {
      item,
      d: path,
      popTx: (7.5 * Math.cos(rad)).toFixed(2),
      popTy: (7.5 * Math.sin(rad)).toFixed(2),
    }
  })
}

export function CategoryBreakdown() {
  const navigate = useNavigate()
  const os = useOs()
  const { pieSelectedId, setPieSelectedId, setPieHoveredId } = os
  const isExpense = os.pieView === "expense"
  const isTreemap = os.pieShape === "treemap"
  const history = os.catMonthlyHistory
  const month = history[Math.max(0, Math.min(history.length - 1, os.catMonthIndex))]
  const cats = monthCategorySpend(os.expenseCategories, os.catMonthIndex, history)
  const hidden = useMemo(() => new Set(os.pieHiddenIds), [os.pieHiddenIds])
  const wrapperRef = useRef<HTMLDivElement>(null)
  const treemapRef = useRef<HTMLDivElement>(null)
  const [tmSize, setTmSize] = useState({ w: 320, h: 360 })
  const [tooltip, setTooltip] = useState<{ x: number; y: number; item: PieItem } | null>(null)
  const [editing, setEditing] = useState(false)
  const [holdId, setHoldId] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const suppressClick = useRef(false)
  const touchCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => () => touchCleanupRef.current?.(), [])

  function startHoldDrag(sourceId: string, startX: number, startY: number) {
    touchCleanupRef.current?.()
    setHoldId(sourceId)
    let armed = false
    let latestOverId: string | null = null

    const holdTimer = window.setTimeout(() => {
      armed = true
      suppressClick.current = true
      setHoldId(null)
      setDragId(sourceId)
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(15)
      }
    }, 2000)

    const pointFromEvent = (event: PointerEvent | TouchEvent) => {
      if ("touches" in event) {
        const touch = event.touches[0] ?? event.changedTouches[0]
        return touch ? { x: touch.clientX, y: touch.clientY } : null
      }
      return { x: event.clientX, y: event.clientY }
    }

    const onMove = (event: PointerEvent | TouchEvent) => {
      const pt = pointFromEvent(event)
      if (!pt) return
      if (!armed) {
        if (Math.hypot(pt.x - startX, pt.y - startY) > 8) {
          cleanup()
          setHoldId(null)
        }
        return
      }
      if (event.cancelable) event.preventDefault()
      const targetEl = document.elementFromPoint(pt.x, pt.y)?.closest<HTMLElement>("[data-cat-id]")
      const targetId = targetEl?.dataset.catId ?? null
      const nextOver = targetId && targetId !== sourceId ? targetId : null
      if (nextOver !== latestOverId) {
        latestOverId = nextOver
        setOverId(nextOver)
      }
    }

    const cleanup = () => {
      window.clearTimeout(holdTimer)
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("touchmove", onMove)
      window.removeEventListener("pointerup", onEnd)
      window.removeEventListener("pointercancel", onEnd)
      window.removeEventListener("touchend", onEnd)
      window.removeEventListener("touchcancel", onEnd)
      touchCleanupRef.current = null
    }

    const onEnd = (event: PointerEvent | TouchEvent) => {
      cleanup()
      setHoldId(null)
      if (armed) {
        if (
          (event.type === "pointerup" || event.type === "touchend") &&
          latestOverId &&
          latestOverId !== sourceId
        ) {
          os.reorderCats(sourceId, latestOverId)
        }
        setDragId(null)
        setOverId(null)
        window.setTimeout(() => { suppressClick.current = false }, 80)
      }
    }

    window.addEventListener("pointermove", onMove)
    window.addEventListener("touchmove", onMove, { passive: false })
    window.addEventListener("pointerup", onEnd)
    window.addEventListener("pointercancel", onEnd)
    window.addEventListener("touchend", onEnd)
    window.addEventListener("touchcancel", onEnd)
    touchCleanupRef.current = cleanup
  }

  const recentAvgByKey = useMemo(
    () => recentCategoryAvgMap(os.expenseCategories, history, os.todayISO, 3),
    [history, os.expenseCategories, os.todayISO]
  )
  const regFloors = useMemo(
    () => regularFloorByCategory(os.regularExpenses),
    [os.regularExpenses]
  )

  const items: PieItem[] = useMemo(() => {
    const activeMonthKey = month?.key ?? os.todayISO.slice(0, 7)
    if (isExpense) {
      return cats.map((cat) => {
        const key = canonicalCategory(cat.categoryKey)
        const meta = categoryMeta(key)
        const budget = resolveCategoryBudget(key, os.budgetPlan)
        const rollover = computeCategoryRollover({
          categoryId: cat.id,
          budget,
          history,
          monthKey: activeMonthKey,
        })
        const evaluation = evaluateCategoryStatus({
          categoryKey: key,
          spent: cat.spent,
          monthlyAvg: cat.monthlyAvg,
          recentAvg: recentAvgByKey[key] ?? cat.monthlyAvg,
          regularFloor: regFloors[key] ?? 0,
          rollover,
          budget,
        })
        return {
          id: cat.id,
          name: cat.name,
          categoryKey: key,
          value: cat.spent,
          monthlyAvg: cat.monthlyAvg,
          color: meta.color,
          badge: meta.badge,
          evaluation,
        }
      })
    }
    return monthCategoryIncome(os.transactions, activeMonthKey)
  }, [cats, history, isExpense, month?.key, os.budgetPlan, os.todayISO, os.transactions, recentAvgByKey, regFloors])

  const visibleItems = useMemo(
    () => items.filter((item) => !hidden.has(item.id)),
    [hidden, items]
  )
  const activeItems = useMemo(
    () => visibleItems.filter((item) => item.value > 0),
    [visibleItems]
  )
  const totalVal = useMemo(
    () => activeItems.reduce((sum, item) => sum + item.value, 0),
    [activeItems]
  )
  const totalAvg = visibleItems.reduce((sum, item) => sum + item.monthlyAvg, 0)
  const slices = useMemo(
    () => (isTreemap ? [] : buildDonutSlices(activeItems, totalVal)),
    [activeItems, isTreemap, totalVal]
  )

  useEffect(() => {
    const el = treemapRef.current
    if (!el || !isTreemap) return
    const measure = () => setTmSize({ w: Math.max(240, el.clientWidth || 320), h: el.clientHeight || 360 })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [isTreemap])

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      if (!pieSelectedId) return
      const target = event.target as HTMLElement | null
      if (target?.closest(".pie-leg-row")) return
      setPieSelectedId(null)
      setPieHoveredId(null)
    }
    document.addEventListener("click", onDoc)
    return () => document.removeEventListener("click", onDoc)
  }, [pieSelectedId, setPieSelectedId, setPieHoveredId])

  useEffect(() => {
    if (!editing) return
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setEditing(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [editing])

  const tree = isTreemap ? computeTreemapRects(activeItems, 0, 0, tmSize.w, tmSize.h) : []
  const focusId = os.pieHoveredId || os.pieSelectedId
  const focus = focusId && !hidden.has(focusId) ? items.find((item) => item.id === focusId) : null
  const pctAvg = totalAvg > 0 ? Math.round((totalVal / totalAvg) * 100) : 0

  function showTip(item: PieItem, clientX: number, clientY: number) {
    const rect = wrapperRef.current?.getBoundingClientRect()
    if (!rect) return
    setTooltip({
      item,
      x: Math.min(rect.width - 185, Math.max(4, clientX - rect.left + 12)),
      y: Math.max(4, clientY - rect.top - 58),
    })
  }

  function onCatClick(item: PieItem) {
    if (editing || !month) return
    if (os.pieSelectedId !== item.id) {
      os.setPieSelectedId(item.id)
      return
    }
    os.setPieSelectedId(null)
    os.setPieHoveredId(null)
    os.drillToCategory(item, month, isExpense ? "Expense" : "Income")
    navigate("/transactions")
  }

  function toggleHidden(id: string) {
    if (hidden.has(id)) {
      os.setPieHiddenIds(os.pieHiddenIds.filter((itemId) => itemId !== id))
      return
    }
    const remaining = activeItems.filter((item) => item.id !== id)
    if (!remaining.length) {
      os.toast("Keep one category", "The pie needs at least one visible category", "badge-amber")
      return
    }
    os.setPieHiddenIds([...os.pieHiddenIds, id])
  }

  function toggleEditing() {
    setEditing((prev) => {
      const next = !prev
      if (next) {
        os.setPieSelectedId(null)
        os.setPieHoveredId(null)
      }
      return next
    })
  }

  const hasExtraHidden = os.pieHiddenIds.some((id) => !(DEFAULT_PIE_HIDDEN_IDS as readonly string[]).includes(id))
  const proj = os.projection
  const isCurrentMonth = month?.key === os.todayISO.slice(0, 7)

  return (
    <section className="init-reveal saas-card p-3.5 sm:p-5" style={{ animationDelay: "0.42s" }}>
      <div className="flex flex-col justify-between gap-3 border-b border-subtle pb-3.5 sm:pb-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-sm font-semibold text-white">
            {isExpense ? "Category Breakdown & Expense Goals" : "Income Breakdown"}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
          <CycleToggle
            value={os.pieView}
            options={[
              { value: "expense", label: "Expense" },
              { value: "income", label: "Income" },
            ]}
            ariaLabel="Breakdown view"
            onChange={(next) => {
              os.setPieView(next)
              os.setPieHoveredId(null)
              os.setPieSelectedId(null)
            }}
          />
          <CycleToggle
            value={os.pieShape}
            options={[
              { value: "donut", label: "Donut", toneClass: "font-semibold text-accent-orange" },
              { value: "treemap", label: "Treemap", toneClass: "font-semibold text-accent-orange" },
            ]}
            ariaLabel="Chart shape"
            className="font-mono"
            onChange={(next) => {
              os.setPieShape(next)
              os.setPieHoveredId(null)
            }}
          />
          <div className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-canvas p-0.5 font-mono text-[11px]">
            <button type="button" aria-label="Previous Month" disabled={os.catMonthIndex <= 0} className="cursor-pointer rounded-md px-2 py-1 text-[#94a3b8] hover:bg-elevated hover:text-white disabled:opacity-40" onClick={() => os.setCatMonthIndex(Math.max(0, os.catMonthIndex - 1))}>‹</button>
            <span className="min-w-[74px] px-2 py-1 text-center font-semibold text-white tabular-nums">{month?.label ?? "Nov 2026"}</span>
            <button type="button" aria-label="Next Month" disabled={os.catMonthIndex >= history.length - 1} className="cursor-pointer rounded-md px-2 py-1 text-[#94a3b8] hover:bg-elevated hover:text-white disabled:opacity-40" onClick={() => os.setCatMonthIndex(Math.min(history.length - 1, os.catMonthIndex + 1))}>›</button>
          </div>
          {isExpense ? (
            <button
              type="button"
              aria-label="Configure expense goals and limits"
              title="Set category goals, limits & fixed baselines"
              className={cn(
                "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-medium transition-colors",
                proj.hasAnyCustomBudget
                  ? "border border-subtle bg-surface text-[#cbd5e1] hover:border-strong hover:bg-elevated hover:text-white"
                  : "badge-orange hover:opacity-90"
              )}
              onClick={() => os.setBudgetModal({})}
            >
              <Target className="h-3.5 w-3.5 text-accent-orange" />
              <span>Goals</span>
            </button>
          ) : null}
          <button
            type="button"
            aria-pressed={editing}
            aria-label={editing ? "Done editing pie categories" : "Edit pie categories"}
            title={editing ? "Done editing pie categories" : "Show, hide, or reorder pie categories"}
            className={cn(
              "ml-auto inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg p-1.5 transition-colors",
              editing
                ? "badge-amber hover:opacity-90"
                : "border border-subtle bg-surface text-[#94a3b8] hover:border-strong hover:bg-elevated hover:text-white"
            )}
            onClick={(event) => {
              event.stopPropagation()
              toggleEditing()
            }}
          >
            {editing ? <Check className="h-3.5 w-3.5" /> : <SquarePen className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-1 items-start gap-3.5 sm:mt-4 sm:gap-5 lg:grid-cols-12">
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-subtle/70 bg-canvas/60 p-2.5 sm:p-3 lg:col-span-4">
          <div ref={wrapperRef} className="relative flex w-full items-center justify-center py-0 select-none">
            {!isTreemap ? (
              <svg className="donut-reveal h-[276px] w-[276px] max-w-full overflow-visible sm:h-[296px] sm:w-[296px]" viewBox="0 0 220 220">
                {slices.length ? slices.map((slice) => {
                  if (!slice.d) return null
                  const isHov = focusId === slice.item.id
                  const isDim = Boolean(focusId) && !isHov
                  return (
                    <path
                      key={slice.item.id}
                      className="pie-slice"
                      d={slice.d}
                      fill={slice.item.color}
                      fillOpacity={isHov ? 0.46 : 0.26}
                      stroke={slice.item.color}
                      strokeWidth={isHov ? 2.4 : 1.6}
                      strokeOpacity={isHov ? 1 : 0.88}
                      style={{
                        transform: `translate(${isHov ? slice.popTx : 0}px, ${isHov ? slice.popTy : 0}px)`,
                        opacity: isDim ? 0.42 : 1,
                        filter: isHov ? `drop-shadow(0 0 8px ${slice.item.color}66)` : "none",
                      }}
                      onMouseEnter={() => os.setPieHoveredId(slice.item.id)}
                      onMouseMove={(e) => showTip(slice.item, e.clientX, e.clientY)}
                      onMouseLeave={() => { os.setPieHoveredId(null); setTooltip(null) }}
                    />
                  )
                }) : (
                  <circle cx="110" cy="110" r="84" fill="none" stroke="#282c37" strokeWidth="26" />
                )}
              </svg>
            ) : (
              <div ref={treemapRef} className="relative h-[360px] w-full overflow-hidden rounded-lg bg-canvas sm:h-[390px]">
                {tree.map((box) => {
                  const pct = totalVal > 0 ? ((box.item.value / totalVal) * 100).toFixed(1) : "0.0"
                  const compact = box.w < 78 || box.h < 48
                  const isHov = focusId === box.item.id
                  const isDim = Boolean(focusId) && !isHov
                  return (
                    <div
                      key={box.item.id}
                      className="treemap-tile absolute flex flex-col items-center justify-center overflow-hidden p-1.5 text-center select-none"
                      style={{
                        left: box.x,
                        top: box.y,
                        width: Math.max(0, box.w - 1),
                        height: Math.max(0, box.h - 1),
                        background: `${box.item.color}26`,
                        border: `1px solid ${box.item.color}66`,
                        opacity: isDim ? 0.45 : 1,
                        filter: isHov ? "brightness(1.22)" : "none",
                      }}
                      onMouseEnter={() => os.setPieHoveredId(box.item.id)}
                      onMouseLeave={() => os.setPieHoveredId(null)}
                    >
                      <div className={cn("max-w-full truncate leading-tight font-semibold text-white", compact ? "text-[10px]" : "text-xs")}>{box.item.name}</div>
                      <div className={cn("mt-0.5 font-mono font-semibold tabular-nums", compact ? "text-[10px]" : "text-[11px]")} style={{ color: box.item.color }}>{pct}%</div>
                    </div>
                  )
                })}
              </div>
            )}
            {!isTreemap ? (() => {
              const centerLabelText = focus && totalVal > 0 ? focus.name.toUpperCase() : `${getShortMonthCode(month?.label ?? "Nov 2026")} ${isExpense ? "EXPENSE" : "INCOME"}`
              const centerValueText = focus && totalVal > 0 ? `${((focus.value / totalVal) * 100).toFixed(1)}%` : formatHkdInt(totalVal)
              const centerValuePx = Math.max(11, Math.min(22, Math.floor(195 / Math.max(7, centerValueText.length))))
              const focusAmountText = focus && totalVal > 0 ? formatHkdInt(focus.value) : ""
              return (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <div className="flex max-w-[54%] flex-col items-center">
                    <span className="max-w-full truncate text-[10px] font-semibold tracking-wider text-[#64748b] uppercase">
                      {centerLabelText}
                    </span>
                    <span
                      data-testid="donut-center-value"
                      className="mt-0.5 font-mono leading-tight font-semibold whitespace-nowrap text-white tabular-nums transition-[font-size] duration-150"
                      style={{ fontSize: `${centerValuePx}px` }}
                    >
                      {centerValueText}
                    </span>
                    {focusAmountText ? (
                      <span
                        className={cn("mt-0.5 font-mono whitespace-nowrap tabular-nums", focusAmountText.length > 13 ? "text-[10px]" : "text-[11px]")}
                        style={{ color: focus!.color }}
                      >
                        {focusAmountText}
                      </span>
                    ) : null}
                  </div>
                </div>
              )
            })() : null}
            {tooltip ? (
              <div className="pointer-events-none absolute z-30 min-w-[195px] rounded-xl border border-strong bg-chrome/95 p-2.5 text-xs shadow-2xl backdrop-blur-md" style={{ left: tooltip.x, top: tooltip.y }}>
                <div className="mb-1 flex items-center justify-between gap-2 border-b border-subtle pb-1">
                  <span className="flex items-center gap-1.5 font-medium text-white">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tooltip.item.color }} />
                    <span>{tooltip.item.name}</span>
                  </span>
                  <span className="font-mono text-[11px] font-semibold tabular-nums" style={{ color: tooltip.item.color }}>
                    {totalVal > 0 ? ((tooltip.item.value / totalVal) * 100).toFixed(1) : "0.0"}%
                  </span>
                </div>
                <div className="space-y-0.5 font-mono text-[11px] text-[#94a3b8] tabular-nums">
                  <div className="flex justify-between gap-3"><span>Amount:</span><span className="text-white">{formatHkdInt(tooltip.item.value)}</span></div>
                  {isExpense && tooltip.item.evaluation ? (
                    tooltip.item.evaluation.mode === "fixed" ? (
                      <div className="flex justify-between gap-3">
                        <span>Fixed Est.:</span>
                        <span className="text-[#cbd5e1]">{formatHkdInt(tooltip.item.evaluation.effectiveFixed)}</span>
                      </div>
                    ) : (
                      <>
                        {tooltip.item.evaluation.goal !== null ? (
                          <div className="flex justify-between gap-3">
                            <span>Goal:</span>
                            <span className="text-accent-green">{formatHkdInt(tooltip.item.evaluation.goal)}</span>
                          </div>
                        ) : null}
                        {tooltip.item.evaluation.limit !== null ? (
                          <div className="flex justify-between gap-3">
                            <span>Limit:</span>
                            <span className="text-accent-amber">{formatHkdInt(tooltip.item.evaluation.limit)}</span>
                          </div>
                        ) : null}
                      </>
                    )
                  ) : tooltip.item.monthlyAvg > 0 ? (
                    <div className="flex justify-between gap-3">
                      <span>vs Monthly Avg:</span>
                      <span className={(() => {
                        const ratio = Math.round((tooltip.item.value / tooltip.item.monthlyAvg) * 100)
                        return ratio >= 100 ? "text-accent-green" : ratio >= 80 ? "text-accent-amber" : "text-[#94a3b8]"
                      })()}>
                        {Math.round((tooltip.item.value / tooltip.item.monthlyAvg) * 100)}% of avg
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
          <div className="w-full space-y-2.5 border-t border-subtle/80 pt-3 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#94a3b8]">Month Total</span>
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <strong className="font-mono text-white tabular-nums">{formatHkdInt(totalVal)}</strong>
                  {isExpense && proj.totalGoalExpense > 0 ? (
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums",
                        totalVal > proj.totalLimitExpense
                          ? "badge-red"
                          : totalVal > proj.totalGoalExpense
                            ? "badge-amber"
                            : "badge-green"
                      )}
                    >
                      {totalVal > proj.totalLimitExpense
                        ? "Over Cap"
                        : totalVal > proj.totalGoalExpense
                          ? "Over Goal"
                          : "On Goal"}
                    </span>
                  ) : !isExpense && totalAvg > 0 ? (
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums",
                        pctAvg >= 100
                          ? "badge-green"
                          : pctAvg >= 80
                            ? "badge-amber"
                            : "bg-elevated text-[#94a3b8]"
                      )}
                    >
                      {pctAvg}%
                    </span>
                  ) : null}
                </div>
              </div>
              {isExpense ? (
                <>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#64748b]">Target (Fixed + Goal)</span>
                    <span className="font-mono whitespace-nowrap text-[#94a3b8] tabular-nums">{formatHkdInt(proj.totalGoalExpense)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#64748b]">Max Cap (Fixed + Limit)</span>
                    <span className="font-mono whitespace-nowrap text-[#94a3b8] tabular-nums">{formatHkdInt(proj.totalLimitExpense)}</span>
                  </div>
                  {isCurrentMonth ? (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#64748b]">Est. EOM Pace</span>
                      <span
                        className={cn(
                          "font-mono whitespace-nowrap tabular-nums",
                          proj.eomPaceStatus === "crit"
                            ? "text-accent-red"
                            : proj.eomPaceStatus === "warn"
                              ? "text-accent-amber"
                              : "text-accent-green"
                        )}
                      >
                        {formatHkdInt(proj.eomPaceExpense)}
                      </span>
                    </div>
                  ) : null}
                </>
              ) : totalAvg > 0 ? (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#64748b]">Monthly Avg</span>
                  <span className="font-mono whitespace-nowrap text-[#94a3b8] tabular-nums">{formatHkdInt(totalAvg)}</span>
                </div>
              ) : null}
            </div>
            {isExpense ? (
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-subtle/50 pt-2 font-mono text-[10px] text-[#64748b]">
                <span className="flex items-center gap-1 whitespace-nowrap text-accent-green"><span className="h-1.5 w-1.5 rounded-full bg-accent-green" />≤ Goal</span>
                <span className="flex items-center gap-1 whitespace-nowrap text-accent-amber"><span className="h-1.5 w-1.5 rounded-full bg-accent-amber" />Goal–Limit</span>
                <span className="flex items-center gap-1 whitespace-nowrap text-accent-red"><span className="h-1.5 w-1.5 rounded-full bg-accent-red" />&gt; Limit</span>
                <span className="flex items-center gap-1 whitespace-nowrap text-[#94a3b8]"><span className="h-1.5 w-1.5 rounded-full bg-[#94a3b8]" />Fixed</span>
              </div>
            ) : null}
          </div>
        </div>
        <div className="lg:col-span-8">
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {items.map((item) => {
              const isHidden = hidden.has(item.id)
              if (!editing && isHidden) return null
              const isHovered = os.pieHoveredId === item.id
              const isSelected = os.pieSelectedId === item.id
              const pctShare = totalVal > 0 ? ((item.value / totalVal) * 100).toFixed(1) : "0.0"
              const ev = item.evaluation
              const isFixed = isExpense && ev?.mode === "fixed"
              const isCrit = isExpense && ev?.status === "crit"
              const isWarn = isExpense && ev?.status === "warn"
              const incomeRatio = item.monthlyAvg > 0 ? Math.round((item.value / item.monthlyAvg) * 100) : 0
              const barWidth = isExpense
                ? ev?.barWidthPct ?? 0
                : Math.min(100, Number(pctShare))

              let rightMetaLabel = ""
              let subLeftText = ""
              if (isExpense && ev) {
                if (ev.mode === "fixed") {
                  rightMetaLabel = `Est. ${formatHkdInt(ev.effectiveFixed)}`
                  subLeftText = regFloors[item.categoryKey]
                    ? `Regular ${formatHkdInt(regFloors[item.categoryKey]!)}`
                    : `Avg ${formatHkdInt(item.monthlyAvg)}`
                } else if (ev.isConfigured) {
                  const parts: string[] = []
                  if (ev.goal !== null) parts.push(`Goal ${formatHkdInt(ev.goal)}`)
                  if (ev.limit !== null) parts.push(`Max ${formatHkdInt(ev.limit)}`)
                  rightMetaLabel = parts.join(" · ")
                  if (ev.limit !== null && item.value > ev.limit) {
                    subLeftText = `+${formatHkdInt(item.value - ev.limit)} over limit`
                  } else if (ev.goal !== null && item.value > ev.goal) {
                    subLeftText =
                      ev.limit !== null
                        ? `${formatHkdInt(ev.limit - item.value)} left to limit`
                        : `+${formatHkdInt(item.value - ev.goal)} over goal`
                  } else if (ev.goal !== null) {
                    subLeftText = `${formatHkdInt(ev.goal - item.value)} left to goal`
                  } else if (ev.limit !== null) {
                    subLeftText = `${formatHkdInt(ev.limit - item.value)} left to limit`
                  }
                } else {
                  rightMetaLabel = item.monthlyAvg > 0 ? `Avg ${formatHkdInt(item.monthlyAvg)}` : "No goal"
                  subLeftText = "Using avg"
                }
              }

              return (
                <div
                  key={item.id}
                  data-cat-id={item.id}
                  data-cat-holding={holdId === item.id ? "true" : undefined}
                  data-cat-dragging={dragId === item.id ? "true" : undefined}
                  draggable={editing && isExpense}
                  style={{ ["--cat-color" as string]: item.color }}
                  className={cn(
                    "pie-leg-row cursor-pointer rounded-xl border bg-canvas/85 p-2.5",
                    isCrit ? "border-accent-red/40 threshold-row-crit" : isWarn ? "border-accent-amber/40 threshold-row-warn" : "border-subtle",
                    isHovered && "is-hovered",
                    isSelected && "is-selected",
                    isHidden && "is-hidden-cat",
                    holdId === item.id && "cat-holding",
                    dragId === item.id && "cat-dragging",
                    overId === item.id && "cat-drag-over"
                  )}
                  onMouseEnter={() => os.setPieHoveredId(item.id)}
                  onMouseLeave={() => { if (os.pieHoveredId === item.id) os.setPieHoveredId(null) }}
                  onContextMenu={(event) => {
                    if (editing && isExpense) event.preventDefault()
                  }}
                  onPointerDown={(event) => {
                    if (!editing || !isExpense || event.button !== 0) return
                    if ((event.target as HTMLElement).closest("button")) return
                    startHoldDrag(item.id, event.clientX, event.clientY)
                  }}
                  onClick={() => {
                    if (suppressClick.current) return
                    if (editing) {
                      toggleHidden(item.id)
                      return
                    }
                    onCatClick(item)
                  }}
                  onDragStart={(event) => {
                    if (!editing || !isExpense) {
                      event.preventDefault()
                      return
                    }
                    touchCleanupRef.current?.()
                    setHoldId(null)
                    setDragId(item.id)
                    suppressClick.current = true
                    event.dataTransfer.effectAllowed = "move"
                    event.dataTransfer.setData("text/plain", item.id)
                  }}
                  onDragEnd={() => {
                    setDragId(null)
                    setOverId(null)
                    window.setTimeout(() => { suppressClick.current = false }, 40)
                  }}
                  onDragOver={(event) => {
                    if (!editing || !dragId || dragId === item.id) return
                    event.preventDefault()
                    setOverId(item.id)
                  }}
                  onDragLeave={() => { if (overId === item.id) setOverId(null) }}
                  onDrop={(event) => {
                    if (!editing || !dragId || dragId === item.id) return
                    event.preventDefault()
                    setOverId(null)
                    os.reorderCats(dragId, item.id)
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {editing && isExpense ? (
                        <span
                          aria-hidden="true"
                          title="Hold 2s to drag and reorder"
                          className="cat-grip inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-subtle/60 bg-elevated/50 text-[#94a3b8]"
                        >
                          <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
                            <circle cx="5" cy="3.5" r="1.2" /><circle cx="11" cy="3.5" r="1.2" /><circle cx="5" cy="8" r="1.2" /><circle cx="11" cy="8" r="1.2" /><circle cx="5" cy="12.5" r="1.2" /><circle cx="11" cy="12.5" r="1.2" />
                          </svg>
                        </span>
                      ) : null}
                      {editing ? (
                        <button
                          type="button"
                          aria-pressed={!isHidden}
                          aria-label={isHidden ? `Show ${item.name} in pie chart` : `Hide ${item.name} from pie chart`}
                          title={isHidden ? `Show ${item.name}` : `Hide ${item.name}`}
                          className={cn(
                            "inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                            isHidden
                              ? "border-subtle bg-elevated text-[#64748b] hover:text-white"
                              : "border-accent-green/40 bg-accent-green/10 text-accent-green hover:bg-accent-green/20"
                          )}
                          onMouseDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation()
                            toggleHidden(item.id)
                          }}
                        >
                          {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      ) : null}
                      <span className={cn("cat-icon-badge flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", item.badge)}>
                        <CategoryIcon name={item.categoryKey} className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span className={cn("text-xs font-semibold text-white", isHidden && "line-through")}>{item.name}</span>
                          {isExpense ? (
                            isFixed ? (
                              <span className="shrink-0 rounded border border-subtle bg-elevated px-1.5 py-0.2 font-mono text-[9px] font-medium text-[#94a3b8]">
                                Fixed
                              </span>
                            ) : (
                              <>
                                {ev?.ratioPct !== null && ev?.ratioPct !== undefined ? (
                                  <span className={cn(
                                    "shrink-0 font-mono text-[11px] font-bold tabular-nums",
                                    isCrit ? "text-accent-red drop-shadow-[0_0_8px_rgba(240,113,120,0.65)]" : isWarn ? "text-accent-amber" : item.value > 0 ? "text-accent-green" : "text-[#64748b]"
                                  )}>{ev.ratioPct}%</span>
                                ) : null}
                                {isCrit ? (
                                  <span title="Over limit" className="inline-flex shrink-0 items-center justify-center text-accent-red drop-shadow-[0_0_7px_rgba(240,113,120,0.85)]">
                                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
                                  </span>
                                ) : isWarn ? (
                                  <span title="Over goal (within limit)" className="inline-flex shrink-0 items-center justify-center text-accent-amber">
                                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
                                  </span>
                                ) : null}
                              </>
                            )
                          ) : (
                            <span className={cn(
                              "shrink-0 font-mono text-[11px] font-bold tabular-nums",
                              incomeRatio >= 100 ? "text-accent-green" : incomeRatio >= 80 ? "text-accent-amber" : "text-[#64748b]"
                            )}>{incomeRatio}%</span>
                          )}
                          {!editing ? (
                            <span className={cn("pie-leg-cancel-hint shrink-0 font-mono text-[9px]", isSelected ? "font-semibold text-accent-orange" : "text-[#94a3b8]")}>{isSelected ? "open →" : "select"}</span>
                          ) : null}
                        </div>
                        {!isExpense ? <div className="font-mono text-[10px] text-[#64748b] tabular-nums">{pctShare}% share</div> : null}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="whitespace-nowrap text-xs font-semibold text-white">
                        {formatHkdInt(item.value)}
                      </div>
                      {isExpense ? (
                        <div className="whitespace-nowrap text-[10px] text-[#64748b]">{rightMetaLabel}</div>
                      ) : item.monthlyAvg > 0 ? (
                        <div className="whitespace-nowrap text-[10px] text-[#64748b]">Avg {formatHkdInt(item.monthlyAvg)}</div>
                      ) : null}
                    </div>
                  </div>
                  <div className="relative mt-2 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-300",
                        isExpense && !isFixed && (isCrit ? "threshold-bar-crit" : isWarn ? "threshold-bar-warn" : "threshold-bar-ok")
                      )}
                      style={{
                        width: `${barWidth.toFixed(1)}%`,
                        ...(!isExpense || isFixed ? { backgroundColor: item.color } : {}),
                      }}
                    />
                    {isExpense && ev?.goalMarkerPct !== null && ev?.goalMarkerPct !== undefined ? (
                      <span
                        title={`Goal: ${formatHkdInt(ev.goal ?? 0)}`}
                        className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white/80"
                        style={{ left: `${ev.goalMarkerPct.toFixed(1)}%` }}
                      />
                    ) : null}
                  </div>
                  {isExpense ? (
                    <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[10px] text-[#64748b] tabular-nums">
                      <span
                        className={cn(
                          "truncate",
                          isCrit ? "text-accent-red" : isWarn ? "text-accent-amber" : "text-[#64748b]"
                        )}
                      >
                        {subLeftText}
                        {ev && ev.rollover > 0 ? (
                          <span className="ml-1.5 text-accent-green">
                            (+{formatHkdInt(ev.rollover)} {ev.rolloverMonths}M rollover)
                          </span>
                        ) : null}
                      </span>
                      {!editing && !isFixed && !ev?.isConfigured ? (
                        <button
                          type="button"
                          className="shrink-0 cursor-pointer text-accent-orange hover:underline"
                          onClick={(e) => {
                            e.stopPropagation()
                            os.setBudgetModal({ focusCategoryKey: item.categoryKey })
                          }}
                        >
                          Set goal
                        </button>
                      ) : (
                        <span className="shrink-0">{pctShare}% share</span>
                      )}
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        </div>
      </div>
      {editing || hasExtraHidden ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3 text-xs">
          {editing ? (
            <span className="text-[#64748b]">
              Toggle visibility · hold 2s to drag &amp; reorder · at least one stays visible
            </span>
          ) : (
            <span />
          )}
          {hasExtraHidden ? (
            <button type="button" className="cursor-pointer font-mono text-[11px] text-accent-blue hover:underline" onClick={() => os.setPieHiddenIds([...DEFAULT_PIE_HIDDEN_IDS])}>Reset excluded</button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
