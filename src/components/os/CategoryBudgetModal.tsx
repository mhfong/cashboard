import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Lock, RotateCcw, Sparkles, Target } from "lucide-react"
import { CategoryIcon } from "@/os/BrandMark.tsx"
import {
  autoFillFlexCategories,
  buildProjectionSummary,
  normalizeBudgetPlan,
  recentCategoryAvgMap,
  regularFloorByCategory,
  resolveCategoryBudget,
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
}

function parseOptionalInput(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  if (!Number.isFinite(num) || num < 0) return null
  return roundCents(num)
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
      else if (row.limit.trim() && l === null) errs[key] = "Enter a valid Limit ≥ 0"
      else if (g !== null && l !== null && l < g) {
        errs[key] = "Limit must be ≥ Goal"
      }
    }
    return errs
  }, [rows])

  const hasErrors = Object.keys(validationErrors).length > 0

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
      }
    }
    return normalizeBudgetPlan({
      categories: nextCats,
      incomeMode,
      customMonthlyIncome: incomeMode === "custom" ? parseOptionalInput(customIncome) : null,
      horizonMonths: os.budgetPlan.horizonMonths,
      basis: os.budgetPlan.basis,
    })
  }, [customIncome, incomeMode, os.budgetPlan.basis, os.budgetPlan.horizonMonths, rows])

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

  function updateRow(key: string, patch: Partial<RowDraft>) {
    setRows((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] ?? { mode: "budget", goal: "", limit: "", fixedEstimate: "" }),
        ...patch,
      },
    }))
  }

  function handleAutoFill() {
    const filled = autoFillFlexCategories(categories, draftPlan, recentAvgByKey)
    setRows((prev) => {
      const next = { ...prev }
      for (const cat of categories) {
        const key = canonicalCategory(cat.categoryKey)
        const row = next[key]
        if (!row || row.mode === "fixed") continue
        const b = filled.categories[key]
        if (b) {
          next[key] = {
            ...row,
            goal: b.goal !== null ? String(b.goal) : "",
            limit: b.limit !== null ? String(b.limit) : "",
          }
        }
      }
      return next
    })
  }

  function handleMatchLimits() {
    setRows((prev) => {
      const next = { ...prev }
      for (const [key, row] of Object.entries(next)) {
        if (row.mode === "budget" && row.goal.trim()) {
          next[key] = { ...row, limit: row.goal }
        }
      }
      return next
    })
  }

  function handleClearFlex() {
    setRows((prev) => {
      const next = { ...prev }
      for (const [key, row] of Object.entries(next)) {
        if (row.mode === "budget") {
          next[key] = { ...row, goal: "", limit: "" }
        }
      }
      return next
    })
  }

  function handleSave() {
    if (hasErrors || !os.ensureEditable()) return
    const prevPlan = os.budgetPlan
    os.setBudgetPlan(draftPlan)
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

  const budgetRows = categories.filter(
    (cat) => rows[canonicalCategory(cat.categoryKey)]?.mode !== "fixed"
  )
  const fixedRows = categories.filter(
    (cat) => rows[canonicalCategory(cat.categoryKey)]?.mode === "fixed"
  )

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
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white sm:text-base">
              <Target className="h-4 w-4 text-accent-orange" />
              <span>Expense Goals, Limits & Projection Plan</span>
            </h3>
            <p className="mt-0.5 text-xs text-[#64748b]">
              Set targets for flexible categories; fixed essentials feed your baseline automatically
            </p>
          </div>
          <button
            type="button"
            aria-label="Close goals modal"
            className="cursor-pointer rounded-md p-1 font-mono text-xs text-[#94a3b8] hover:bg-elevated hover:text-white"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-subtle bg-canvas p-2.5">
              <div className="flex items-center justify-between gap-1 text-[10px] font-medium text-[#94a3b8]">
                <span>Monthly Income</span>
                <button
                  type="button"
                  className="cursor-pointer font-mono text-[10px] text-accent-blue hover:underline"
                  onClick={() => {
                    if (incomeMode === "auto") {
                      setIncomeMode("custom")
                      if (!customIncome.trim()) {
                        setCustomIncome(String(Math.round(preview.projectedMonthlyIncome)))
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
                  min="0"
                  step="100"
                  value={customIncome}
                  onChange={(e) => setCustomIncome(e.target.value)}
                  className="mt-1 w-full rounded-md border border-strong bg-surface px-2 py-1 font-mono text-xs font-semibold text-white focus:border-accent-orange focus:outline-none"
                />
              ) : (
                <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                  {formatHkdInt(preview.projectedMonthlyIncome)}
                </div>
              )}
              <div className="mt-0.5 font-mono text-[10px] text-[#64748b]">
                {incomeMode === "auto" ? "3M completed avg" : "Manual override"}
              </div>
            </div>

            <div className="rounded-xl border border-subtle bg-canvas p-2.5">
              <div className="text-[10px] font-medium text-[#94a3b8]">Fixed Baseline</div>
              <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                {formatHkdInt(preview.totalFixedExpense)}
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-[#64748b] tabular-nums">
                Free: {formatHkdInt(preview.freeCashflow)}
              </div>
            </div>

            <div className="rounded-xl border border-subtle bg-canvas p-2.5">
              <div className="text-[10px] font-medium text-[#94a3b8]">Goal Plan</div>
              <div
                className={cn(
                  "mt-1 font-mono text-sm font-semibold tabular-nums",
                  preview.projectedMonthlySavingGoal >= 0 ? "text-accent-green" : "text-accent-red"
                )}
              >
                {preview.projectedMonthlySavingGoal >= 0 ? "+" : ""}
                {formatHkdInt(preview.projectedMonthlySavingGoal)}
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-[#64748b] tabular-nums">
                Exp {formatHkdInt(preview.totalGoalExpense)} ({preview.savingRateGoalPct}%)
              </div>
            </div>

            <div className="rounded-xl border border-subtle bg-canvas p-2.5">
              <div className="text-[10px] font-medium text-[#94a3b8]">Limit Cap</div>
              <div
                className={cn(
                  "mt-1 font-mono text-sm font-semibold tabular-nums",
                  preview.projectedMonthlySavingLimit >= 0 ? "text-accent-amber" : "text-accent-red"
                )}
              >
                {preview.projectedMonthlySavingLimit >= 0 ? "+" : ""}
                {formatHkdInt(preview.projectedMonthlySavingLimit)}
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-[#64748b] tabular-nums">
                Max {formatHkdInt(preview.totalLimitExpense)}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-white">
                Controllable Categories <span className="font-normal text-[#64748b]">(Goal & Limit)</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-subtle bg-elevated px-2 py-1 font-mono text-[10px] font-medium text-accent-orange transition-colors hover:border-strong"
                  onClick={handleAutoFill}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Auto-fill from Avg</span>
                </button>
                <button
                  type="button"
                  className="cursor-pointer rounded-md border border-subtle bg-elevated px-2 py-1 font-mono text-[10px] text-[#94a3b8] transition-colors hover:border-strong hover:text-white"
                  onClick={handleMatchLimits}
                >
                  Match Limits
                </button>
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-subtle bg-surface px-2 py-1 font-mono text-[10px] text-[#64748b] transition-colors hover:border-strong hover:text-white"
                  onClick={handleClearFlex}
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {budgetRows.map((cat) => {
                const key = canonicalCategory(cat.categoryKey)
                const row = rows[key] ?? { mode: "budget", goal: "", limit: "", fixedEstimate: "" }
                const meta = categoryMeta(key)
                const recentAvg = recentAvgByKey[key] ?? cat.monthlyAvg
                const err = validationErrors[key]
                const isFocused = focusCategoryKey && canonicalCategory(focusCategoryKey) === key

                return (
                  <div
                    key={key}
                    className={cn(
                      "rounded-xl border bg-canvas/85 p-2.5 transition-colors",
                      err ? "border-accent-red/60" : "border-subtle"
                    )}
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", meta.badge)}>
                          <CategoryIcon name={key} className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-white">{cat.name}</div>
                          <div className="font-mono text-[10px] text-[#64748b] tabular-nums">
                            Avg {formatHkdInt(recentAvg)}/mo
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                        <label className="flex flex-1 flex-col gap-0.5 sm:w-28 sm:flex-none">
                          <span className="font-mono text-[9px] text-[#94a3b8] uppercase">Goal (HK$)</span>
                          <input
                            ref={isFocused ? focusInputRef : undefined}
                            aria-label={`${cat.name} goal`}
                            type="number"
                            min="0"
                            step="100"
                            placeholder={String(Math.round(recentAvg))}
                            value={row.goal}
                            onChange={(e) => updateRow(key, { goal: e.target.value })}
                            className="w-full rounded-lg border border-subtle bg-surface px-2.5 py-1.5 font-mono text-xs text-white placeholder-[#475569] focus:border-accent-green focus:outline-none"
                          />
                        </label>
                        <label className="flex flex-1 flex-col gap-0.5 sm:w-28 sm:flex-none">
                          <span className="font-mono text-[9px] text-[#94a3b8] uppercase">Limit (HK$)</span>
                          <input
                            aria-label={`${cat.name} limit`}
                            type="number"
                            min="0"
                            step="100"
                            placeholder={String(Math.round(recentAvg * 1.1))}
                            value={row.limit}
                            onChange={(e) => updateRow(key, { limit: e.target.value })}
                            className={cn(
                              "w-full rounded-lg border bg-surface px-2.5 py-1.5 font-mono text-xs text-white placeholder-[#475569] focus:outline-none",
                              err
                                ? "border-accent-red/70 focus:border-accent-red"
                                : "border-subtle focus:border-accent-amber"
                            )}
                          />
                        </label>
                        <button
                          type="button"
                          title={`Switch ${cat.name} to Fixed`}
                          className="mt-3.5 shrink-0 cursor-pointer rounded-md border border-subtle bg-elevated px-2 py-1.5 font-mono text-[10px] text-[#94a3b8] transition-colors hover:border-strong hover:text-white"
                          onClick={() => updateRow(key, { mode: "fixed" })}
                        >
                          Fixed
                        </button>
                      </div>
                    </div>
                    {err ? (
                      <div className="mt-1.5 font-mono text-[10px] text-accent-red">{err}</div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>

          <div className="space-y-2.5 border-t border-subtle pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Lock className="h-3.5 w-3.5 text-[#94a3b8]" />
                <span>Fixed / Necessary Categories</span>
                <span className="font-normal text-[#64748b]">(No threshold alerts)</span>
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
                            <span className="truncate text-xs font-semibold text-white">{cat.name}</span>
                            <span className="rounded border border-subtle bg-elevated px-1.5 py-0.2 font-mono text-[9px] text-[#94a3b8]">
                              Fixed
                            </span>
                          </div>
                          <div className="font-mono text-[10px] text-[#64748b] tabular-nums">
                            {regFloor > 0
                              ? `Scheduled Regular: ${formatHkdInt(regFloor)}`
                              : `Auto Avg: ${formatHkdInt(recentAvg)}/mo`}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="flex flex-1 flex-col gap-0.5 sm:w-36 sm:flex-none">
                          <span className="font-mono text-[9px] text-[#94a3b8] uppercase">Est. Monthly (HK$)</span>
                          <input
                            aria-label={`${cat.name} fixed estimate`}
                            type="number"
                            min="0"
                            step="100"
                            placeholder={`Auto (${Math.round(autoHint)})`}
                            value={row.fixedEstimate}
                            onChange={(e) => updateRow(key, { fixedEstimate: e.target.value })}
                            className="w-full rounded-lg border border-subtle bg-surface px-2.5 py-1.5 font-mono text-xs text-white placeholder-[#475569] focus:border-strong focus:outline-none"
                          />
                        </label>
                        <button
                          type="button"
                          title={`Switch ${cat.name} to Goal & Limit`}
                          className="mt-3.5 shrink-0 cursor-pointer rounded-md border border-subtle bg-elevated px-2 py-1.5 font-mono text-[10px] text-[#94a3b8] transition-colors hover:border-strong hover:text-white"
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

        <div className="flex items-center justify-between gap-2 border-t border-subtle bg-surface/90 px-4 py-3 sm:px-5">
          <span className="font-mono text-[11px] text-[#64748b]">
            {hasErrors ? "Fix validation errors before saving" : `${budgetRows.length} budgeted · ${fixedRows.length} fixed`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="cursor-pointer rounded-lg border border-subtle bg-elevated px-3 py-1.5 text-xs text-[#94a3b8] hover:text-white"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={hasErrors}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors",
                hasErrors
                  ? "cursor-not-allowed border border-subtle bg-surface text-[#64748b]"
                  : "cursor-pointer bg-accent-orange text-[#13151a] hover:bg-[#eda772]"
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
