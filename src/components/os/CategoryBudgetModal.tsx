import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react"
import { createPortal } from "react-dom"
import { Lock, Minus, Plus, RotateCcw, Scale, ShieldCheck, Sparkles, Target, Unlock } from "lucide-react"
import { CategoryIcon } from "@/os/BrandMark.tsx"
import {
  buildProjectionSummary,
  computeMaxFlexPool,
  DEFAULT_ROLLOVER_MONTHS,
  distributeMaxPool,
  floorTo100,
  normalizeBudgetPlan,
  recentCategoryAvgMap,
  regularFloorByCategory,
  resolveCategoryBudget,
  resolveRolloverMonths,
  roundTo100,
  scaleLimitsToFit,
} from "@/os/budget-plan.ts"
import { roundCents } from "@/os/cash-pools.ts"
import { formatHkdInt } from "@/os/format.ts"
import { canonicalCategory, categoryMeta } from "@/os/logic.ts"
import { useOs } from "@/os/store.tsx"
import type { BudgetPlan, CategoryBudgetMode } from "@/os/types.ts"
import { useBackdropClose } from "@/lib/use-backdrop-close.ts"
import { cn } from "@/lib/utils.ts"

type RowDraft = {
  mode: CategoryBudgetMode
  goal: string
  limit: string
  fixedEstimate: string
  rolloverMonths: number
}

const STEP_HKD = 100
const ROLLOVER_OPTIONS = [3, 6, 0, 1] as const

function nextRolloverWindow(current: number): number {
  const idx = ROLLOVER_OPTIONS.indexOf(current as (typeof ROLLOVER_OPTIONS)[number])
  if (idx < 0) return DEFAULT_ROLLOVER_MONTHS
  return ROLLOVER_OPTIONS[(idx + 1) % ROLLOVER_OPTIONS.length] ?? DEFAULT_ROLLOVER_MONTHS
}

function parseOptionalInput(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  if (!Number.isFinite(num) || num < 0) return null
  return Math.trunc(num)
}

function sanitizeWholeInput(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ""
  const beforeDot = trimmed.split(/[.,]/)[0] ?? ""
  return beforeDot.replace(/[^0-9]/g, "")
}

function blockDecimalKey(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key === "." || e.key === "," || e.key === "e" || e.key === "E" || e.key === "-" || e.key === "+") {
    e.preventDefault()
  }
}

function defaultGoalForLimit(key: string, limit: number): number {
  if (key === "Gambling") return 0
  if (limit <= 0) return 0
  const scaled = roundTo100(limit * 0.85)
  return Math.min(roundTo100(limit), Math.max(0, scaled))
}

export function CategoryBudgetModal({
  focusCategoryKey,
  onClose,
}: {
  focusCategoryKey?: string
  onClose: () => void
}) {
  const os = useOs()
  const backdrop = useBackdropClose(onClose)
  const focusInputRef = useRef<HTMLInputElement>(null)

  const categories = useMemo(
    () =>
      os.expenseCategories.filter(
        (cat) => canonicalCategory(cat.categoryKey).toLowerCase() !== "loan"
      ),
    [os.expenseCategories]
  )

  const recentAvgByKey = useMemo(
    () => recentCategoryAvgMap(categories, os.catMonthlyHistory, os.todayISO, 3),
    [categories, os.catMonthlyHistory, os.todayISO]
  )
  const regFloors = useMemo(
    () => regularFloorByCategory(os.regularExpenses),
    [os.regularExpenses]
  )

  const [incomeMode, setIncomeMode] = useState<"auto" | "custom">(os.budgetPlan.incomeMode)
  const [customIncome, setCustomIncome] = useState(
    os.budgetPlan.customMonthlyIncome !== null ? String(os.budgetPlan.customMonthlyIncome) : ""
  )
  const [minSavingInput, setMinSavingInput] = useState(
    os.budgetPlan.minMonthlySaving !== null ? String(os.budgetPlan.minMonthlySaving) : ""
  )
  const [lockedKeys, setLockedKeys] = useState<Set<string>>(() => new Set())
  const [poolBlockedKey, setPoolBlockedKey] = useState<string | null>(null)
  const [rows, setRows] = useState<Record<string, RowDraft>>(() => {
    const initial: Record<string, RowDraft> = {}
    for (const cat of categories) {
      const key = canonicalCategory(cat.categoryKey)
      const resolved = resolveCategoryBudget(key, os.budgetPlan)
      initial[key] = {
        mode: resolved.mode,
        goal: resolved.goal !== null ? String(resolved.goal) : "",
        limit: resolved.limit !== null ? String(resolved.limit) : "",
        fixedEstimate:
          resolved.fixedEstimate !== null ? String(resolved.fixedEstimate) : "",
        rolloverMonths:
          resolved.mode === "budget" ? resolveRolloverMonths(resolved) : DEFAULT_ROLLOVER_MONTHS,
      }
    }
    return initial
  })

  useEffect(() => {
    if (focusCategoryKey && focusInputRef.current) {
      focusInputRef.current.focus()
      focusInputRef.current.select()
    }
  }, [focusCategoryKey])

  const validationErrors = useMemo(() => {
    const errs: Record<string, string> = {}
    for (const [key, row] of Object.entries(rows)) {
      if (row.mode !== "budget") continue
      const g = parseOptionalInput(row.goal)
      const l = parseOptionalInput(row.limit)
      if (row.goal.trim() && g === null) errs[key] = "Enter a valid Goal ≥ 0"
      else if (row.limit.trim() && l === null) errs[key] = "Enter a valid Max ≥ 0"
      else if (g !== null && l !== null && l < g) {
        errs[key] = "Max must be ≥ Goal"
      }
    }
    return errs
  }, [rows])

  const hasErrors = Object.keys(validationErrors).length > 0
  const parsedMinSaving = parseOptionalInput(minSavingInput)

  const draftPlan: BudgetPlan = useMemo(() => {
    const nextCats: BudgetPlan["categories"] = {}
    for (const [key, row] of Object.entries(rows)) {
      const g = parseOptionalInput(row.goal)
      const l = parseOptionalInput(row.limit)
      const f = parseOptionalInput(row.fixedEstimate)
      nextCats[key] = {
        mode: row.mode,
        goal: row.mode === "budget" ? g : null,
        limit: row.mode === "budget" ? (g !== null && l !== null && l < g ? g : l) : null,
        fixedEstimate: row.mode === "fixed" ? f : null,
        ...(row.mode === "budget" && row.rolloverMonths !== DEFAULT_ROLLOVER_MONTHS
          ? { rolloverMonths: row.rolloverMonths }
          : {}),
      }
    }
    return normalizeBudgetPlan({
      categories: nextCats,
      incomeMode,
      customMonthlyIncome: incomeMode === "custom" ? parseOptionalInput(customIncome) : null,
      minMonthlySaving: parsedMinSaving,
      horizonMonths: os.budgetPlan.horizonMonths,
      basis: os.budgetPlan.basis,
    })
  }, [
    customIncome,
    incomeMode,
    os.budgetPlan.basis,
    os.budgetPlan.horizonMonths,
    parsedMinSaving,
    rows,
  ])

  const preview = useMemo(
    () =>
      buildProjectionSummary({
        categories,
        catMonthlyHistory: os.catMonthlyHistory,
        monthlySeries: os.monthlySeries,
        regularExpenses: os.regularExpenses,
        budgetPlan: draftPlan,
        totalCash: os.kpis.totalCash,
        fallbackMonthlyExpense: os.kpis.monthlyExpense,
        todayISO: os.todayISO,
      }),
    [
      categories,
      draftPlan,
      os.catMonthlyHistory,
      os.kpis.monthlyExpense,
      os.kpis.totalCash,
      os.monthlySeries,
      os.regularExpenses,
      os.todayISO,
    ]
  )

  const budgetRows = categories.filter(
    (cat) => rows[canonicalCategory(cat.categoryKey)]?.mode !== "fixed"
  )
  const fixedRows = categories.filter(
    (cat) => rows[canonicalCategory(cat.categoryKey)]?.mode === "fixed"
  )
  const budgetKeys = budgetRows.map((cat) => canonicalCategory(cat.categoryKey))

  const currentLimitsMap: Record<string, number> = {}
  for (const key of budgetKeys) {
    const row = rows[key]
    const l = row ? parseOptionalInput(row.limit) : null
    const g = row ? parseOptionalInput(row.goal) : null
    currentLimitsMap[key] = l ?? g ?? 0
  }

  const freeCashflow = Math.max(0, preview.freeCashflow)
  const minSavingSliderMax = Math.max(floorTo100(freeCashflow), roundTo100(parsedMinSaving ?? 0), 1000)
  const minSavingSliderVal =
    parsedMinSaving ?? Math.max(0, roundTo100(freeCashflow - preview.totalFlexLimit))
  const minSavingPct =
    preview.projectedMonthlyIncome > 0
      ? Math.round((minSavingSliderVal / preview.projectedMonthlyIncome) * 1000) / 10
      : 0

  const maxFlexPool = computeMaxFlexPool(preview.freeCashflow, parsedMinSaving)
  const allocatedMaxSum = roundCents(
    budgetKeys.reduce((sum, key) => sum + (currentLimitsMap[key] ?? 0), 0)
  )
  const remainingPool = roundCents(maxFlexPool - allocatedMaxSum)
  const sweepableRemaining = floorTo100(Math.max(0, remainingPool))
  const minSavingActive = parsedMinSaving !== null
  const isOverPool = remainingPool < 0
  const isBalanced = remainingPool === 0
  const isPoolExhausted = remainingPool <= 0
  const maxCategoryValue = Math.max(0, ...budgetKeys.map((k) => currentLimitsMap[k] ?? 0))
  const sharedSliderMax = Math.max(floorTo100(maxFlexPool), roundTo100(maxCategoryValue), 1000)
  const stackedTotal = Math.max(maxFlexPool, allocatedMaxSum, 1)

  function updateRow(key: string, patch: Partial<RowDraft>) {
    setPoolBlockedKey(null)
    setRows((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] ?? { mode: "budget", goal: "", limit: "", fixedEstimate: "" }),
        ...patch,
      },
    }))
  }

  function setCategoryMax(key: string, nextVal: number) {
    setPoolBlockedKey(null)
    const clean = roundTo100(Math.max(0, nextVal))
    setRows((prev) => {
      const cur = prev[key] ?? { mode: "budget", goal: "", limit: "", fixedEstimate: "" }
      const curGoal = parseOptionalInput(cur.goal)
      const nextGoal =
        curGoal !== null && curGoal > clean ? String(clean) : cur.goal
      return {
        ...prev,
        [key]: {
          ...cur,
          limit: String(clean),
          goal: nextGoal,
        },
      }
    })
  }

  function handleLimitInputChange(key: string, rawValue: string, maxReachable: number) {
    const cleaned = sanitizeWholeInput(rawValue)
    if (!cleaned) {
      updateRow(key, { limit: "" })
      return
    }
    const parsed = parseOptionalInput(cleaned)
    if (parsed !== null && parsed > maxReachable) {
      setCategoryMax(key, floorTo100(maxReachable))
      setPoolBlockedKey(key)
      return
    }
    updateRow(key, { limit: cleaned })
  }

  function toggleLock(key: string) {
    setLockedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function handleAutoDistribute() {
    setPoolBlockedKey(null)
    const weights: Record<string, number> = {}
    for (const key of budgetKeys) {
      weights[key] = key === "Gambling" ? Math.min(500, recentAvgByKey[key] ?? 0) : recentAvgByKey[key] ?? 0
    }
    const distributed = distributeMaxPool({
      categoryKeys: budgetKeys,
      pool: maxFlexPool,
      currentLimits: currentLimitsMap,
      lockedKeys,
      weightsByKey: weights,
    })
    setRows((prev) => {
      const next = { ...prev }
      for (const key of budgetKeys) {
        if (lockedKeys.has(key)) continue
        const row = next[key]
        if (!row || row.mode !== "budget") continue
        const nextLimit = roundTo100(distributed[key] ?? 0)
        const curGoal = parseOptionalInput(row.goal)
        const nextGoal =
          curGoal === null || curGoal > nextLimit
            ? defaultGoalForLimit(key, nextLimit)
            : roundTo100(curGoal)
        next[key] = {
          ...row,
          limit: String(nextLimit),
          goal: String(nextGoal),
        }
      }
      return next
    })
  }

  function handleScaleToFit() {
    setPoolBlockedKey(null)
    const scaled = scaleLimitsToFit({
      categoryKeys: budgetKeys,
      pool: maxFlexPool,
      currentLimits: currentLimitsMap,
      lockedKeys,
    })
    setRows((prev) => {
      const next = { ...prev }
      for (const key of budgetKeys) {
        if (lockedKeys.has(key)) continue
        const row = next[key]
        if (!row || row.mode !== "budget") continue
        const nextLimit = roundTo100(scaled[key] ?? 0)
        const curGoal = parseOptionalInput(row.goal)
        const nextGoal =
          curGoal !== null && curGoal > nextLimit ? String(nextLimit) : row.goal
        next[key] = {
          ...row,
          limit: String(nextLimit),
          goal: nextGoal,
        }
      }
      return next
    })
  }

  function handleSweepToMinSaving() {
    if (sweepableRemaining <= 0) return
    setPoolBlockedKey(null)
    const nextMin = roundTo100((parsedMinSaving ?? 0) + sweepableRemaining)
    setMinSavingInput(String(nextMin))
  }

  function handleClearFlex() {
    setPoolBlockedKey(null)
    setRows((prev) => {
      const next = { ...prev }
      for (const [key, row] of Object.entries(next)) {
        if (row.mode === "budget" && !lockedKeys.has(key)) {
          next[key] = { ...row, goal: "", limit: "" }
        }
      }
      return next
    })
  }

  function handleSave() {
    if (hasErrors || isOverPool || !os.ensureEditable()) return
    const snappedCats: BudgetPlan["categories"] = {}
    for (const [key, cat] of Object.entries(draftPlan.categories)) {
      const snappedGoal = cat.goal !== null ? roundTo100(cat.goal) : null
      const snappedLimit = cat.limit !== null ? roundTo100(cat.limit) : null
      snappedCats[key] = {
        mode: cat.mode,
        goal: cat.mode === "budget" ? snappedGoal : null,
        limit:
          cat.mode === "budget"
            ? snappedGoal !== null && snappedLimit !== null && snappedLimit < snappedGoal
              ? snappedGoal
              : snappedLimit
            : null,
        fixedEstimate: cat.mode === "fixed" && cat.fixedEstimate !== null ? roundTo100(cat.fixedEstimate) : null,
        ...(cat.mode === "budget" && cat.rolloverMonths !== undefined
          ? { rolloverMonths: cat.rolloverMonths }
          : {}),
      }
    }
    const snappedPlan = normalizeBudgetPlan({
      ...draftPlan,
      categories: snappedCats,
      customMonthlyIncome:
        draftPlan.customMonthlyIncome !== null ? roundTo100(draftPlan.customMonthlyIncome) : null,
      minMonthlySaving:
        draftPlan.minMonthlySaving !== null ? roundTo100(draftPlan.minMonthlySaving) : null,
    })
    const prevPlan = os.budgetPlan
    os.setBudgetPlan(snappedPlan)
    os.toast(
      "Goals & Limits Saved",
      `Projected saving: ${formatHkdInt(preview.projectedMonthlySavingGoal)}/mo`,
      "badge-green",
      () => {
        os.setBudgetPlan(prevPlan)
      }
    )
    onClose()
  }

  const minSavingFillPct = Math.min(100, Math.max(0, (minSavingSliderVal / minSavingSliderMax) * 100))

  return createPortal(
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      {...backdrop}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Expense Goals, Limits & Projection Plan"
        className="saas-card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-subtle px-4 py-3.5 sm:px-5 sm:py-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink sm:text-base">
              <Target className="h-4 w-4 text-accent-orange" />
              <span>Expense Goals, Limits & Projection Plan</span>
            </h3>
            <p className="mt-0.5 text-xs text-ink-subtle">
              Set your minimum monthly saving first, then drag bars or type exact HK$ caps per category
            </p>
          </div>
          <button
            type="button"
            aria-label="Close goals modal"
            className="cursor-pointer rounded-md p-1 font-mono text-xs text-ink-secondary hover:bg-elevated hover:text-ink"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {/* Step 1: Income - Fixed = Free Cashflow */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-subtle bg-canvas p-2.5">
              <div className="flex items-center justify-between gap-1 text-[10px] font-medium text-ink-secondary">
                <span className="truncate">Monthly Income</span>
                <button
                  type="button"
                  className="shrink-0 cursor-pointer font-mono text-[10px] text-accent-blue hover:underline"
                  onClick={() => {
                    if (incomeMode === "auto") {
                      setIncomeMode("custom")
                      if (!customIncome.trim()) {
                        setCustomIncome(String(roundTo100(preview.projectedMonthlyIncome)))
                      }
                    } else {
                      setIncomeMode("auto")
                    }
                  }}
                >
                  {incomeMode === "auto" ? "Auto ▾" : "Custom ▾"}
                </button>
              </div>
              {incomeMode === "custom" ? (
                <input
                  aria-label="Custom monthly income"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="100"
                  value={customIncome}
                  onKeyDown={blockDecimalKey}
                  onChange={(e) => setCustomIncome(sanitizeWholeInput(e.target.value))}
                  onBlur={() => {
                    const v = parseOptionalInput(customIncome)
                    if (v !== null) setCustomIncome(String(roundTo100(v)))
                  }}
                  className="mt-1 w-full rounded-md border border-strong bg-surface px-2 py-1 font-mono text-xs font-semibold text-ink focus:border-accent-orange focus:outline-none"
                />
              ) : (
                <div className="mt-1 font-mono text-sm font-semibold text-ink tabular-nums">
                  {formatHkdInt(preview.projectedMonthlyIncome)}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-subtle bg-canvas p-2.5">
              <div className="text-[10px] font-medium text-ink-secondary">Fixed Baseline</div>
              <div className="mt-1 font-mono text-sm font-semibold text-ink tabular-nums">
                −{formatHkdInt(preview.totalFixedExpense)}
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-ink-subtle">
                {fixedRows.length} fixed categories
              </div>
            </div>

            <div className="rounded-xl border border-subtle bg-canvas p-2.5">
              <div className="text-[10px] font-medium text-ink-secondary">Free Cashflow</div>
              <div className="mt-1 font-mono text-sm font-semibold text-accent-cyan tabular-nums">
                {formatHkdInt(preview.freeCashflow)}
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-ink-subtle">
                Saving + Max Caps
              </div>
            </div>
          </div>

          {/* Step 2: Min Monthly Saving Floor */}
          <div className="space-y-3 rounded-xl border border-accent-green/30 bg-canvas/90 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg badge-green">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <span>Min Monthly Saving</span>
                    <span className="rounded badge-green px-1.5 py-0.2 font-mono text-[10px] tabular-nums">
                      {minSavingPct}%
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-ink-subtle tabular-nums">
                    {os.budgetPlan.horizonMonths}M guaranteed floor: +{formatHkdInt(roundCents(minSavingSliderVal * os.budgetPlan.horizonMonths))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] text-ink-secondary">HK$</span>
                <input
                  aria-label="Min monthly saving"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="100"
                  placeholder={String(roundTo100(minSavingSliderVal))}
                  value={minSavingInput}
                  onKeyDown={blockDecimalKey}
                  onChange={(e) => setMinSavingInput(sanitizeWholeInput(e.target.value))}
                  onBlur={() => {
                    const v = parseOptionalInput(minSavingInput)
                    if (v !== null) setMinSavingInput(String(roundTo100(v)))
                  }}
                  className="w-28 rounded-lg border border-strong bg-surface px-2.5 py-1.5 font-mono text-xs font-semibold text-accent-green tabular-nums focus:border-accent-green focus:outline-none"
                />
              </div>
            </div>

            <input
              aria-label="Min monthly saving slider"
              type="range"
              min={0}
              max={minSavingSliderMax}
              step={STEP_HKD}
              value={Math.min(minSavingSliderMax, minSavingSliderVal)}
              onChange={(e) => setMinSavingInput(String(roundTo100(Number(e.target.value))))}
              className="budget-range-slider"
              style={
                {
                  "--slider-color": "var(--accent-green)",
                  "--slider-pct": `${minSavingFillPct.toFixed(1)}%`,
                  "--slider-avail-pct": "100%",
                } as CSSProperties
              }
            />

            {/* Step 3: Distributable Max Pool Bar */}
            <div className="space-y-2 border-t border-subtle/80 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-mono text-[11px] text-ink-secondary tabular-nums">
                  Distributable Max Pool:{" "}
                  <strong className="text-ink">{formatHkdInt(maxFlexPool)}</strong>
                </div>
                <span
                  data-testid="pool-remaining-badge"
                  className={cn(
                    "rounded px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums",
                    isOverPool
                      ? "badge-red"
                      : isBalanced
                        ? "badge-green"
                        : "badge-cyan"
                  )}
                >
                  {isOverPool
                    ? `Over pool by ${formatHkdInt(Math.abs(remainingPool))}`
                    : isBalanced
                      ? "Balanced · HK$ 0 left"
                      : `${formatHkdInt(remainingPool)} left to distribute`}
                </span>
              </div>

              <div
                className={cn(
                  "flex h-2.5 w-full overflow-hidden rounded-full bg-elevated",
                  isOverPool && "ring-1 ring-accent-red/70"
                )}
                aria-label="Category max pool distribution bar"
              >
                {budgetRows.map((cat) => {
                  const key = canonicalCategory(cat.categoryKey)
                  const amt = currentLimitsMap[key] ?? 0
                  if (amt <= 0) return null
                  const meta = categoryMeta(key)
                  const widthPct = (amt / stackedTotal) * 100
                  return (
                    <div
                      key={key}
                      title={`${cat.name}: ${formatHkdInt(amt)}`}
                      className="h-full transition-all duration-150"
                      style={{
                        width: `${widthPct.toFixed(2)}%`,
                        backgroundColor: meta.color,
                      }}
                    />
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-subtle bg-elevated px-2 py-1 font-mono text-[10px] font-medium text-accent-orange transition-colors hover:border-strong"
                    onClick={handleAutoDistribute}
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Auto-Distribute</span>
                  </button>
                  {isOverPool ? (
                    <button
                      type="button"
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md badge-red px-2 py-1 font-mono text-[10px] font-semibold transition-opacity hover:opacity-90"
                      onClick={handleScaleToFit}
                    >
                      <Scale className="h-3 w-3" />
                      <span>Scale to Fit</span>
                    </button>
                  ) : null}
                  {minSavingActive && sweepableRemaining > 0 ? (
                    <button
                      type="button"
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md badge-green px-2 py-1 font-mono text-[10px] font-semibold transition-opacity hover:opacity-90"
                      onClick={handleSweepToMinSaving}
                    >
                      <span>+{formatHkdInt(sweepableRemaining)} → Min Saving</span>
                    </button>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-subtle bg-surface px-2 py-1 font-mono text-[10px] text-ink-subtle transition-colors hover:border-strong hover:text-ink"
                  onClick={handleClearFlex}
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  <span>Clear unlocked</span>
                </button>
              </div>
            </div>
          </div>

          {/* Step 4: Controllable Category Drag-Bar Allocators */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-ink">
                Distribute Max Caps & Goals{" "}
                <span className="font-normal text-ink-subtle">(Drag bar or type exact HK$)</span>
              </div>
              <span className="font-mono text-[10px] text-ink-subtle tabular-nums">
                Goal Saving: {preview.projectedMonthlySavingGoal >= 0 ? "+" : ""}
                {formatHkdInt(preview.projectedMonthlySavingGoal)}/mo
              </span>
            </div>

            <div className="space-y-2">
              {budgetRows.map((cat) => {
                const key = canonicalCategory(cat.categoryKey)
                const row = rows[key] ?? { mode: "budget", goal: "", limit: "", fixedEstimate: "" }
                const meta = categoryMeta(key)
                const recentAvg = recentAvgByKey[key] ?? cat.monthlyAvg
                const err = validationErrors[key]
                const isFocused = focusCategoryKey && canonicalCategory(focusCategoryKey) === key
                const isLocked = lockedKeys.has(key)
                const curMax = currentLimitsMap[key] ?? 0
                const sharePct =
                  maxFlexPool > 0 ? Math.round((curMax / maxFlexPool) * 100) : 0
                const maxReachable = Math.max(curMax, curMax + floorTo100(Math.max(0, remainingPool)))
                const blockedAtZero = isPoolExhausted && curMax === 0
                const fillPct = Math.min(100, (curMax / sharedSliderMax) * 100)
                const availPct = Math.min(100, (maxReachable / sharedSliderMax) * 100)
                const canStepUp = !isLocked && remainingPool >= STEP_HKD
                const canStepDown = !isLocked && curMax > 0
                const showPoolBlockedHint = poolBlockedKey === key && isPoolExhausted

                return (
                  <div
                    key={key}
                    className={cn(
                      "space-y-2 rounded-xl border bg-canvas/85 p-3 transition-colors",
                      err
                        ? "border-accent-red/60"
                        : isLocked
                          ? "border-accent-orange/35"
                          : "border-subtle",
                      blockedAtZero && "opacity-65"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", meta.badge)}>
                          <CategoryIcon name={key} className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-ink">{cat.name}</span>
                            <span className="rounded bg-elevated px-1.5 py-0.2 font-mono text-[9px] text-ink-secondary tabular-nums">
                              {sharePct}%
                            </span>
                            {blockedAtZero ? (
                              <span className="rounded border border-subtle bg-surface px-1.5 py-0.2 font-mono text-[9px] text-ink-subtle">
                                Pool full
                              </span>
                            ) : null}
                          </div>
                          <div className="font-mono text-[10px] text-ink-subtle tabular-nums">
                            3M Avg {formatHkdInt(recentAvg)}/mo
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Cycle ${cat.name} rollover window`}
                          title={
                            row.rolloverMonths > 0
                              ? `Roll over unused goal up to ${row.rolloverMonths} months (click to change)`
                              : "Rollover off (click to enable)"
                          }
                          className={cn(
                            "shrink-0 cursor-pointer rounded-md border px-2 py-1 font-mono text-[10px] transition-colors",
                            row.rolloverMonths > 0
                              ? "border-accent-green/35 bg-accent-green/10 text-accent-green hover:bg-accent-green/20"
                              : "border-subtle bg-elevated text-ink-subtle hover:border-strong hover:text-ink"
                          )}
                          onClick={() =>
                            updateRow(key, {
                              rolloverMonths: nextRolloverWindow(row.rolloverMonths),
                            })
                          }
                        >
                          {row.rolloverMonths > 0 ? `Roll ${row.rolloverMonths}M` : "Roll Off"}
                        </button>
                        <button
                          type="button"
                          aria-pressed={isLocked}
                          aria-label={isLocked ? `Unlock ${cat.name}` : `Lock ${cat.name}`}
                          title={isLocked ? `Unlock ${cat.name}` : `Lock ${cat.name} during auto-distribute`}
                          className={cn(
                            "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border transition-colors",
                            isLocked
                              ? "badge-orange"
                              : "border-subtle bg-elevated text-ink-subtle hover:border-strong hover:text-ink"
                          )}
                          onClick={() => toggleLock(key)}
                        >
                          {isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                        </button>
                        <button
                          type="button"
                          title={`Switch ${cat.name} to Fixed`}
                          className="shrink-0 cursor-pointer rounded-md border border-subtle bg-elevated px-2 py-1 font-mono text-[10px] text-ink-secondary transition-colors hover:border-strong hover:text-ink"
                          onClick={() => updateRow(key, { mode: "fixed" })}
                        >
                          Fixed
                        </button>
                      </div>
                    </div>

                    {/* Interactive Max Drag Bar */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Decrease ${cat.name} max by 100`}
                        disabled={!canStepDown}
                        className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-subtle bg-elevated text-ink-soft transition-colors hover:border-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
                        onClick={() => {
                          const nextVal =
                            curMax % STEP_HKD === 0
                              ? Math.max(0, curMax - STEP_HKD)
                              : floorTo100(curMax)
                          setCategoryMax(key, nextVal)
                        }}
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <input
                        aria-label={`${cat.name} max slider`}
                        type="range"
                        min={0}
                        max={sharedSliderMax}
                        step={STEP_HKD}
                        disabled={isLocked || blockedAtZero}
                        value={Math.min(sharedSliderMax, curMax)}
                        onChange={(e) => {
                          const raw = roundTo100(Number(e.target.value))
                          if (raw > maxReachable) {
                            setCategoryMax(key, floorTo100(maxReachable))
                            setPoolBlockedKey(key)
                            return
                          }
                          setCategoryMax(key, raw)
                        }}
                        className="budget-range-slider flex-1"
                        style={
                          {
                            "--slider-color": meta.color,
                            "--slider-pct": `${fillPct.toFixed(1)}%`,
                            "--slider-avail-pct": `${availPct.toFixed(1)}%`,
                          } as CSSProperties
                        }
                      />
                      <button
                        type="button"
                        aria-label={`Increase ${cat.name} max by 100`}
                        title={
                          isPoolExhausted
                            ? "Max pool fully used — reduce another category or Min Saving first"
                            : `Increase ${cat.name} max by HK$ 100`
                        }
                        disabled={!canStepUp}
                        className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-subtle bg-elevated text-ink-soft transition-colors hover:border-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
                        onClick={() => {
                          if (remainingPool < STEP_HKD) return
                          const nextVal =
                            curMax % STEP_HKD === 0
                              ? curMax + STEP_HKD
                              : Math.ceil(curMax / STEP_HKD) * STEP_HKD
                          setCategoryMax(key, Math.min(floorTo100(maxReachable), nextVal))
                        }}
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>

                    {/* Exact Dollar Inputs: Max (Limit) + Optional Goal */}
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-0.5">
                        <span className="font-mono text-[9px] text-ink-secondary uppercase">Max / Limit (HK$)</span>
                        <input
                          ref={isFocused ? focusInputRef : undefined}
                          aria-label={`${cat.name} limit`}
                          type="number"
                          inputMode="numeric"
                          min="0"
                          max={maxReachable}
                          step="100"
                          disabled={isLocked || blockedAtZero}
                          placeholder={blockedAtZero ? "Pool full" : "0"}
                          value={row.limit}
                          onKeyDown={blockDecimalKey}
                          onChange={(e) => handleLimitInputChange(key, e.target.value, maxReachable)}
                          onBlur={() => {
                            const v = parseOptionalInput(row.limit)
                            if (v !== null) {
                              setCategoryMax(key, Math.min(floorTo100(maxReachable), roundTo100(v)))
                            }
                          }}
                          className={cn(
                            "w-full rounded-lg border bg-surface px-2.5 py-1.5 font-mono text-xs font-semibold text-ink placeholder-ink-subtle/75 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                            err
                              ? "border-accent-red/70 focus:border-accent-red"
                              : "border-subtle focus:border-accent-amber"
                          )}
                        />
                      </label>
                      <label className="flex flex-col gap-0.5">
                        <span className="font-mono text-[9px] text-ink-secondary uppercase">Goal Target (HK$)</span>
                        <input
                          aria-label={`${cat.name} goal`}
                          type="number"
                          inputMode="numeric"
                          min="0"
                          max={curMax}
                          step="100"
                          disabled={blockedAtZero}
                          placeholder={curMax > 0 ? `≤ ${roundTo100(curMax)}` : "0"}
                          value={row.goal}
                          onKeyDown={blockDecimalKey}
                          onChange={(e) => updateRow(key, { goal: sanitizeWholeInput(e.target.value) })}
                          onBlur={() => {
                            const v = parseOptionalInput(row.goal)
                            if (v !== null) {
                              const snapped = roundTo100(v)
                              updateRow(key, {
                                goal: String(curMax > 0 ? Math.min(roundTo100(curMax), snapped) : snapped),
                              })
                            }
                          }}
                          className="w-full rounded-lg border border-subtle bg-surface px-2.5 py-1.5 font-mono text-xs text-ink placeholder-ink-subtle/75 focus:border-accent-green focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                        />
                      </label>
                    </div>

                    {err ? (
                      <div className="font-mono text-[10px] text-accent-red">{err}</div>
                    ) : showPoolBlockedHint ? (
                      <div className="font-mono text-[10px] text-accent-amber">
                        Max pool used — reduce another category or Min Saving to add more
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Step 5: Fixed / Necessary Categories */}
          <div className="space-y-2.5 border-t border-subtle pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Lock className="h-3.5 w-3.5 text-ink-secondary" />
                <span>Fixed / Necessary Categories</span>
                <span className="font-normal text-ink-subtle">(Deducted before pool)</span>
              </div>
            </div>

            <div className="space-y-2">
              {fixedRows.map((cat) => {
                const key = canonicalCategory(cat.categoryKey)
                const row = rows[key] ?? { mode: "fixed", goal: "", limit: "", fixedEstimate: "" }
                const meta = categoryMeta(key)
                const regFloor = regFloors[key] ?? 0
                const recentAvg = recentAvgByKey[key] ?? cat.monthlyAvg
                const autoHint = regFloor > 0 ? regFloor : recentAvg
                const parsedFixed = parseOptionalInput(row.fixedEstimate)
                const belowRegular = regFloor > 0 && parsedFixed !== null && parsedFixed < regFloor

                return (
                  <div
                    key={key}
                    className="rounded-xl border border-subtle bg-canvas/65 p-2.5"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", meta.badge)}>
                          <CategoryIcon name={key} className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-ink">{cat.name}</span>
                            <span className="rounded border border-subtle bg-elevated px-1.5 py-0.2 font-mono text-[9px] text-ink-secondary">
                              Fixed
                            </span>
                          </div>
                          <div className="font-mono text-[10px] text-ink-subtle tabular-nums">
                            {regFloor > 0
                              ? `Scheduled Regular: ${formatHkdInt(regFloor)}`
                              : `Auto Avg: ${formatHkdInt(recentAvg)}/mo`}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="flex flex-1 flex-col gap-0.5 sm:w-36 sm:flex-none">
                          <span className="font-mono text-[9px] text-ink-secondary uppercase">Est. Monthly (HK$)</span>
                          <input
                            aria-label={`${cat.name} fixed estimate`}
                            type="number"
                            inputMode="numeric"
                            min="0"
                            step="100"
                            placeholder={`Auto (${roundTo100(autoHint)})`}
                            value={row.fixedEstimate}
                            onKeyDown={blockDecimalKey}
                            onChange={(e) => updateRow(key, { fixedEstimate: sanitizeWholeInput(e.target.value) })}
                            onBlur={() => {
                              const v = parseOptionalInput(row.fixedEstimate)
                              if (v !== null) updateRow(key, { fixedEstimate: String(roundTo100(v)) })
                            }}
                            className="w-full rounded-lg border border-subtle bg-surface px-2.5 py-1.5 font-mono text-xs text-ink placeholder-ink-subtle/75 focus:border-strong focus:outline-none"
                          />
                        </label>
                        <button
                          type="button"
                          title={`Switch ${cat.name} to Goal & Limit`}
                          className="mt-3.5 shrink-0 cursor-pointer rounded-md border border-subtle bg-elevated px-2 py-1.5 font-mono text-[10px] text-ink-secondary transition-colors hover:border-strong hover:text-ink"
                          onClick={() => updateRow(key, { mode: "budget" })}
                        >
                          Set Goal
                        </button>
                      </div>
                    </div>
                    {belowRegular ? (
                      <div className="mt-1.5 font-mono text-[10px] text-accent-amber">
                        Below scheduled regular expenses ({formatHkdInt(regFloor)})
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle bg-surface/90 px-4 py-3 sm:px-5">
          <span className={cn("font-mono text-[11px] tabular-nums", hasErrors || isOverPool ? "text-accent-red" : "text-ink-secondary")}>
            {hasErrors
              ? "Fix validation errors before saving"
              : isOverPool
                ? `Over pool by ${formatHkdInt(Math.abs(remainingPool))} — reduce caps or click Scale to Fit`
                : `Limit Saving: ${formatHkdInt(preview.projectedMonthlySavingLimit)}/mo · Goal: ${formatHkdInt(preview.projectedMonthlySavingGoal)}/mo`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-xs text-ink-secondary hover:text-ink"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={hasErrors || isOverPool}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors",
                hasErrors || isOverPool
                  ? "cursor-not-allowed border border-subtle bg-surface text-ink-subtle"
                  : "btn-premium-cta cursor-pointer"
              )}
              onClick={handleSave}
            >
              Save Plan
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
