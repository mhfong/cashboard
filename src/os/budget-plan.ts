import { roundCents } from "@/os/cash-pools.ts"
import { addMonthsIso, comboLabelToYearMonth, formatHkdInt, yearMonthToComboLabel } from "@/os/format.ts"
import { canonicalCategory } from "@/os/logic.ts"
import type {
  BudgetPlan,
  CategoryBudget,
  CategoryBudgetMode,
  ExpenseCategory,
  MonthlyPoint,
  MonthHistory,
  ProjectionBasis,
  ProjectionHorizon,
  RegularExpense,
} from "@/os/types.ts"

export const DEFAULT_FIXED_CATEGORY_KEYS = new Set(["Home", "Bills", "Tax", "Transport"])
export const DEFAULT_ROLLOVER_MONTHS = 3

const NON_LINEAR_PACE_KEYS = new Set(["Home", "Bills", "Tax", "Transport", "Travel"])

export function defaultModeForCategory(categoryKey: string): CategoryBudgetMode {
  return DEFAULT_FIXED_CATEGORY_KEYS.has(canonicalCategory(categoryKey)) ? "fixed" : "budget"
}

export function resolveRolloverMonths(budget: Pick<CategoryBudget, "mode" | "rolloverMonths">): number {
  if (budget.mode !== "budget") return 0
  if (budget.rolloverMonths === undefined || budget.rolloverMonths === null) {
    return DEFAULT_ROLLOVER_MONTHS
  }
  const num = Number(budget.rolloverMonths)
  if (!Number.isFinite(num) || num < 0) return DEFAULT_ROLLOVER_MONTHS
  return Math.min(12, Math.trunc(num))
}

export function createEmptyBudgetPlan(): BudgetPlan {
  return {
    categories: {},
    incomeMode: "auto",
    customMonthlyIncome: null,
    minMonthlySaving: null,
    horizonMonths: 6,
    basis: "savings",
  }
}

function cleanNonNegativeAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null
  const num = Number(raw)
  if (!Number.isFinite(num) || num < 0) return null
  return roundCents(num)
}

export function normalizeCategoryBudget(
  categoryKey: string,
  raw: unknown
): CategoryBudget {
  const defaultMode = defaultModeForCategory(categoryKey)
  if (!raw || typeof raw !== "object") {
    return { mode: defaultMode, goal: null, limit: null, fixedEstimate: null }
  }
  const rec = raw as Record<string, unknown>
  const mode: CategoryBudgetMode =
    rec.mode === "fixed" ? "fixed" : rec.mode === "budget" ? "budget" : defaultMode
  const goal = cleanNonNegativeAmount(rec.goal)
  let limit = cleanNonNegativeAmount(rec.limit)
  if (goal !== null && limit !== null && limit < goal) {
    limit = goal
  }
  const fixedEstimate = cleanNonNegativeAmount(rec.fixedEstimate)
  const rawRollover = rec.rolloverMonths
  let rolloverMonths: number | undefined
  if (mode === "budget" && rawRollover !== undefined && rawRollover !== null) {
    const parsed = Number(rawRollover)
    if (Number.isFinite(parsed) && parsed >= 0) {
      const clamped = Math.min(12, Math.trunc(parsed))
      if (clamped !== DEFAULT_ROLLOVER_MONTHS) {
        rolloverMonths = clamped
      }
    }
  }
  return rolloverMonths !== undefined
    ? { mode, goal, limit, fixedEstimate, rolloverMonths }
    : { mode, goal, limit, fixedEstimate }
}

export function normalizeBudgetPlan(raw: unknown): BudgetPlan {
  const base = createEmptyBudgetPlan()
  if (!raw || typeof raw !== "object") return base
  const rec = raw as Record<string, unknown>

  const categories: Record<string, CategoryBudget> = {}
  if (rec.categories && typeof rec.categories === "object" && !Array.isArray(rec.categories)) {
    for (const [rawKey, entry] of Object.entries(rec.categories as Record<string, unknown>)) {
      const key = canonicalCategory(rawKey)
      if (!key || key.toLowerCase() === "loan") continue
      const normalized = normalizeCategoryBudget(key, entry)
      const isDefaultMode = normalized.mode === defaultModeForCategory(key)
      if (
        isDefaultMode &&
        normalized.goal === null &&
        normalized.limit === null &&
        normalized.fixedEstimate === null &&
        normalized.rolloverMonths === undefined
      ) {
        continue
      }
      categories[key] = normalized
    }
  }

  const incomeMode = rec.incomeMode === "custom" ? "custom" : "auto"
  const customMonthlyIncome = cleanNonNegativeAmount(rec.customMonthlyIncome)
  const minMonthlySaving = cleanNonNegativeAmount(rec.minMonthlySaving)
  const horizonRaw = Number(rec.horizonMonths)
  const horizonMonths: ProjectionHorizon =
    horizonRaw === 3 || horizonRaw === 6 || horizonRaw === 12 ? horizonRaw : 6
  const basis: ProjectionBasis = rec.basis === "cash" ? "cash" : "savings"

  return {
    categories,
    incomeMode,
    customMonthlyIncome,
    minMonthlySaving,
    horizonMonths,
    basis,
  }
}

export function resolveCategoryBudget(categoryKey: string, plan: BudgetPlan): CategoryBudget {
  const key = canonicalCategory(categoryKey)
  return normalizeCategoryBudget(key, plan.categories[key])
}

export type CategoryHealthStatus = "ok" | "warn" | "crit" | "fixed" | "unset"

export type CategoryEvaluation = {
  mode: CategoryBudgetMode
  status: CategoryHealthStatus
  goal: number | null
  limit: number | null
  baseGoal: number | null
  baseLimit: number | null
  rollover: number
  rolloverMonths: number
  fixedEstimate: number | null
  effectiveFixed: number
  /** Percentage of spent vs primary reference (goal if set, else limit, else avg). Null when denominator is 0 and spent > 0. */
  ratioPct: number | null
  /** Progress bar fill width in [0, 100]. */
  barWidthPct: number
  /** Position in [0, 100] to render the vertical Goal tick on the Limit track, or null. */
  goalMarkerPct: number | null
  isConfigured: boolean
}

export function regularFloorByCategory(
  regularExpenses: readonly RegularExpense[]
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const item of regularExpenses) {
    const key = canonicalCategory(item.category)
    out[key] = roundCents((out[key] ?? 0) + Math.max(0, Number(item.amount) || 0))
  }
  return out
}

export function computeCategoryRollover(input: {
  categoryId: string
  budget: CategoryBudget
  history: readonly MonthHistory[]
  monthKey: string
}): number {
  if (input.budget.mode !== "budget" || input.budget.goal === null || input.budget.goal <= 0) {
    return 0
  }
  const windowMonths = resolveRolloverMonths(input.budget)
  if (windowMonths <= 0) return 0

  const priorMonths = input.history
    .filter((m) => m.key < input.monthKey)
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-windowMonths)

  let carry = 0
  for (const m of priorMonths) {
    const mSpent = Math.max(0, Number(m.spentById[input.categoryId]) || 0)
    const mAvailable = roundCents(input.budget.goal + carry)
    carry = Math.max(0, roundCents(mAvailable - mSpent))
  }
  return carry
}

export function evaluateCategoryStatus(input: {
  categoryKey: string
  spent: number
  monthlyAvg: number
  recentAvg?: number
  regularFloor?: number
  rollover?: number
  budget: CategoryBudget
}): CategoryEvaluation {
  const spent = Math.max(0, Number(input.spent) || 0)
  const avgRef = Math.max(0, Number(input.recentAvg ?? input.monthlyAvg) || 0)
  const regFloor = Math.max(0, Number(input.regularFloor) || 0)
  const rolloverMonths = resolveRolloverMonths(input.budget)

  if (input.budget.mode === "fixed") {
    const effectiveFixed =
      input.budget.fixedEstimate !== null
        ? input.budget.fixedEstimate
        : regFloor > 0
          ? regFloor
          : roundCents(avgRef)
    const barWidthPct =
      effectiveFixed > 0
        ? Math.min(100, Math.max(spent > 0 ? 4 : 0, (spent / effectiveFixed) * 100))
        : spent > 0
          ? 100
          : 0
    const ratioPct =
      effectiveFixed > 0 ? Math.round((spent / effectiveFixed) * 100) : spent === 0 ? 0 : null

    return {
      mode: "fixed",
      status: "fixed",
      goal: null,
      limit: null,
      baseGoal: null,
      baseLimit: null,
      rollover: 0,
      rolloverMonths: 0,
      fixedEstimate: input.budget.fixedEstimate,
      effectiveFixed,
      ratioPct,
      barWidthPct,
      goalMarkerPct: null,
      isConfigured: input.budget.fixedEstimate !== null || regFloor > 0,
    }
  }

  const { goal: baseGoal, limit: baseLimit } = input.budget
  const isConfigured = baseGoal !== null || baseLimit !== null

  if (!isConfigured) {
    const ratio = avgRef > 0 ? (spent / avgRef) * 100 : 0
    const status: CategoryHealthStatus =
      avgRef <= 0 ? "unset" : ratio > 100 ? "crit" : ratio >= 80 ? "warn" : "ok"
    return {
      mode: "budget",
      status: avgRef > 0 ? status : "unset",
      goal: null,
      limit: null,
      baseGoal: null,
      baseLimit: null,
      rollover: 0,
      rolloverMonths,
      fixedEstimate: null,
      effectiveFixed: 0,
      ratioPct: avgRef > 0 ? Math.round(ratio) : spent === 0 ? 0 : null,
      barWidthPct: Math.min(100, Math.max(spent > 0 ? 4 : 0, ratio)),
      goalMarkerPct: null,
      isConfigured: false,
    }
  }

  const rollover =
    baseGoal !== null && baseGoal > 0 && rolloverMonths > 0
      ? Math.max(0, roundCents(Number(input.rollover) || 0))
      : 0
  const goal = baseGoal !== null ? roundCents(baseGoal + rollover) : null
  const limit = baseLimit !== null ? roundCents(baseLimit + rollover) : null

  let status: CategoryHealthStatus = "ok"
  if (goal !== null && limit !== null) {
    if (spent > limit) status = "crit"
    else if (spent > goal) status = "warn"
    else status = "ok"
  } else if (limit !== null) {
    const ratio = limit > 0 ? (spent / limit) * 100 : spent > 0 ? 101 : 0
    if (spent > limit) status = "crit"
    else if (ratio >= 80) status = "warn"
    else status = "ok"
  } else if (goal !== null) {
    status = spent > goal ? "warn" : "ok"
  }

  const trackMax = limit ?? goal ?? 0
  const barWidthPct =
    trackMax > 0
      ? Math.min(100, Math.max(spent > 0 ? 4 : 0, (spent / trackMax) * 100))
      : spent > 0
        ? 100
        : 0

  const goalMarkerPct =
    goal !== null && limit !== null && limit > 0 && goal < limit
      ? Math.min(98, Math.max(2, (goal / limit) * 100))
      : limit !== null && goal === null && limit > 0
        ? 80
        : null

  const ratioRef = goal !== null ? goal : limit
  const ratioPct =
    ratioRef !== null && ratioRef > 0
      ? Math.round((spent / ratioRef) * 100)
      : spent === 0
        ? 0
        : null

  return {
    mode: "budget",
    status,
    goal,
    limit,
    baseGoal,
    baseLimit,
    rollover,
    rolloverMonths,
    fixedEstimate: null,
    effectiveFixed: 0,
    ratioPct,
    barWidthPct,
    goalMarkerPct,
    isConfigured: true,
  }
}

export function roundTo100(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.round(value / 100) * 100
}

export function floorTo100(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.floor(value / 100) * 100
}

export function recentCategoryAvgMap(
  categories: readonly ExpenseCategory[],
  history: readonly MonthHistory[],
  todayISO: string,
  monthsWindow = 3
): Record<string, number> {
  const curYM = String(todayISO ?? "").slice(0, 7)
  const completed = history.filter((m) => (!curYM || m.key < curYM))
  const slice = (completed.length > 0 ? completed : history).slice(-monthsWindow)
  const denom = Math.max(1, slice.length)
  const out: Record<string, number> = {}
  for (const cat of categories) {
    const key = canonicalCategory(cat.categoryKey)
    if (!slice.length) {
      out[key] = roundCents(cat.monthlyAvg)
      continue
    }
    const sum = slice.reduce((acc, m) => acc + (m.spentById[cat.id] ?? 0), 0)
    out[key] = roundCents(sum / denom)
  }
  return out
}

export function autoFillFlexCategories(
  categories: readonly ExpenseCategory[],
  currentPlan: BudgetPlan,
  recentAvgByKey: Record<string, number>
): BudgetPlan {
  const nextCats: Record<string, CategoryBudget> = { ...currentPlan.categories }
  for (const cat of categories) {
    const key = canonicalCategory(cat.categoryKey)
    if (key.toLowerCase() === "loan") continue
    const existing = resolveCategoryBudget(key, currentPlan)
    if (existing.mode === "fixed") continue
    const avg = recentAvgByKey[key] ?? cat.monthlyAvg
    const goal = key === "Gambling" ? 0 : roundTo100(avg * 0.9)
    const limit = key === "Gambling" ? Math.max(500, roundTo100(avg)) : Math.max(goal, roundTo100(avg * 1.15))
    nextCats[key] = {
      mode: "budget",
      goal,
      limit,
      fixedEstimate: null,
    }
  }
  return normalizeBudgetPlan({ ...currentPlan, categories: nextCats })
}

const MONTH_SHORT_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const

export type DetectedBonusMonth = {
  monthNum: number
  monthShort: string
  bonusExtra: number
  historicalIncome: number
  lastSeenMonthKey: string
  occurrences: number
}

export type ExpenseBehaviorInsight = {
  sampleMonths: number
  medianExpense: number
  minExpense: number
  maxExpense: number
  volatilityPct: number
  consistency: "steady" | "moderate" | "spiky"
  trendDirection: "rising" | "cooling" | "steady"
  trendPct: number
  fixedSharePct: number
  flexSharePct: number
  peakMonthShort: string | null
  peakMonthDeltaPct: number
  lowMonthShort: string | null
  topFlexCategoryKey: string | null
  topFlexCategoryName: string | null
  topFlexMonthlyAvg: number
  topFlexSharePct: number
  seasonalFactorByMonth: Record<number, number>
}

function medianOf(values: readonly number[]): number {
  if (!values.length) return 0
  const sorted = values.slice().sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
}

type CompletedMonthSample = {
  index: number
  monthKey: string | null
  monthNum: number | null
  income: number
  expense: number
}

function collectCompletedMonthSamples(
  monthlySeries: readonly MonthlyPoint[],
  todayISO: string,
  history: readonly MonthHistory[]
): CompletedMonthSample[] {
  const curYM = String(todayISO ?? "").slice(0, 7)
  const samples: CompletedMonthSample[] = []
  for (let i = 0; i < monthlySeries.length; i += 1) {
    const pt = monthlySeries[i]
    if (!pt) continue
    const histKey = history[i]?.key ?? comboLabelToYearMonth(pt.label) ?? null
    const isCompleted = histKey ? !curYM || histKey < curYM : i < monthlySeries.length - 1
    if (!isCompleted) continue
    const monthNum = histKey ? Number.parseInt(histKey.slice(5, 7), 10) || null : null
    samples.push({
      index: i,
      monthKey: histKey,
      monthNum,
      income: Math.max(0, Number(pt.income) || 0),
      expense: Math.max(0, Number(pt.expense) || 0),
    })
  }
  return samples
}

/**
 * Detects historical bonus income months (income >= 1.35x median and >= HK$5,000 above median)
 * so they do not inflate regular monthly baseline income, while preserving them as expected
 * recurring annual bonus boosts in matching future calendar months.
 */
export function detectBonusIncomeMonths(
  monthlySeries: readonly MonthlyPoint[],
  todayISO: string,
  history: readonly MonthHistory[]
): {
  regularBaseIncome: number
  bonusMonths: DetectedBonusMonth[]
  bonusByMonthNum: Record<number, DetectedBonusMonth>
} {
  const completed = collectCompletedMonthSamples(monthlySeries, todayISO, history)
  const withIncome = completed.filter((s) => s.income > 0)
  if (!withIncome.length) {
    const positive = monthlySeries.filter((p) => p.income > 0)
    const fallback = positive.length
      ? roundCents(positive.reduce((sum, p) => sum + p.income, 0) / positive.length)
      : 0
    return { regularBaseIncome: fallback, bonusMonths: [], bonusByMonthNum: {} }
  }

  const medIncome = medianOf(withIncome.map((s) => s.income))
  const isBonusSample = (s: CompletedMonthSample) =>
    withIncome.length >= 3 && s.income >= medIncome * 1.35 && s.income - medIncome >= 5000

  const regularSamples = withIncome.filter((s) => !isBonusSample(s))
  const recentRegular = (regularSamples.length > 0 ? regularSamples : withIncome).slice(-3)
  const regularBaseIncome = roundCents(
    recentRegular.reduce((sum, s) => sum + s.income, 0) / Math.max(1, recentRegular.length)
  )

  const bonusBuckets = new Map<
    number,
    { totalIncome: number; count: number; lastSeenMonthKey: string }
  >()
  for (const s of withIncome) {
    if (!isBonusSample(s) || !s.monthNum) continue
    const prev = bonusBuckets.get(s.monthNum)
    const mk = s.monthKey ?? ""
    if (!prev) {
      bonusBuckets.set(s.monthNum, { totalIncome: s.income, count: 1, lastSeenMonthKey: mk })
    } else {
      bonusBuckets.set(s.monthNum, {
        totalIncome: prev.totalIncome + s.income,
        count: prev.count + 1,
        lastSeenMonthKey: mk > prev.lastSeenMonthKey ? mk : prev.lastSeenMonthKey,
      })
    }
  }

  const bonusMonths: DetectedBonusMonth[] = []
  const bonusByMonthNum: Record<number, DetectedBonusMonth> = {}
  for (const [monthNum, bucket] of bonusBuckets.entries()) {
    const avgHistIncome = roundCents(bucket.totalIncome / bucket.count)
    const bonusExtra = roundCents(Math.max(0, avgHistIncome - regularBaseIncome))
    if (bonusExtra < 2500) continue
    const entry: DetectedBonusMonth = {
      monthNum,
      monthShort: MONTH_SHORT_NAMES[monthNum - 1] ?? String(monthNum),
      bonusExtra,
      historicalIncome: avgHistIncome,
      lastSeenMonthKey: bucket.lastSeenMonthKey,
      occurrences: bucket.count,
    }
    bonusMonths.push(entry)
    bonusByMonthNum[monthNum] = entry
  }
  bonusMonths.sort((a, b) => a.monthNum - b.monthNum)
  return { regularBaseIncome, bonusMonths, bonusByMonthNum }
}

export function analyzeExpenseBehavior(input: {
  monthlySeries: readonly MonthlyPoint[]
  catMonthlyHistory: readonly MonthHistory[]
  categories: readonly ExpenseCategory[]
  recentAvgByKey: Readonly<Record<string, number>>
  totalFixedExpense: number
  totalFlexGoal: number
  todayISO: string
  fallbackMonthlyExpense: number
}): ExpenseBehaviorInsight {
  const completed = collectCompletedMonthSamples(
    input.monthlySeries,
    input.todayISO,
    input.catMonthlyHistory
  )
  const withExpense = completed.filter((s) => s.expense > 0)
  const expenses = withExpense.map((s) => s.expense)
  const sampleMonths = expenses.length

  const medianExpense = roundCents(
    sampleMonths > 0 ? medianOf(expenses) : input.fallbackMonthlyExpense
  )
  const meanExpense =
    sampleMonths > 0
      ? expenses.reduce((sum, v) => sum + v, 0) / sampleMonths
      : input.fallbackMonthlyExpense
  const minExpense = roundCents(sampleMonths > 0 ? Math.min(...expenses) : input.fallbackMonthlyExpense)
  const maxExpense = roundCents(sampleMonths > 0 ? Math.max(...expenses) : input.fallbackMonthlyExpense)

  const variance =
    sampleMonths >= 2
      ? expenses.reduce((sum, v) => sum + (v - meanExpense) ** 2, 0) / sampleMonths
      : 0
  const stdDev = Math.sqrt(variance)
  const volatilityPct =
    meanExpense > 0 ? Math.round((stdDev / meanExpense) * 1000) / 10 : 0
  const consistency: "steady" | "moderate" | "spiky" =
    volatilityPct < 12 ? "steady" : volatilityPct < 24 ? "moderate" : "spiky"

  let trendPct = 0
  if (sampleMonths >= 4) {
    const recentSlice = expenses.slice(-3)
    const priorSlice = expenses.slice(-6, -3)
    const recentAvg = recentSlice.reduce((s, v) => s + v, 0) / recentSlice.length
    const priorAvg = priorSlice.reduce((s, v) => s + v, 0) / priorSlice.length
    if (priorAvg > 0) {
      trendPct = Math.round(((recentAvg - priorAvg) / priorAvg) * 1000) / 10
    }
  }
  const trendDirection: "rising" | "cooling" | "steady" =
    trendPct >= 4 ? "rising" : trendPct <= -4 ? "cooling" : "steady"

  const byMonth = new Map<number, number[]>()
  for (const s of withExpense) {
    if (!s.monthNum) continue
    const list = byMonth.get(s.monthNum) ?? []
    list.push(s.expense)
    byMonth.set(s.monthNum, list)
  }

  const seasonalFactorByMonth: Record<number, number> = {}
  let peakMonthNum: number | null = null
  let peakRatio = 1
  let lowMonthNum: number | null = null
  let lowRatio = 1
  if (medianExpense > 0 && sampleMonths >= 3) {
    for (const [mNum, vals] of byMonth.entries()) {
      const mAvg = vals.reduce((s, v) => s + v, 0) / vals.length
      const rawRatio = mAvg / medianExpense
      // Gently shrink single-year seasonality toward 1.0 (50% weight) to avoid overfitting one-off spikes
      const weight = vals.length >= 2 ? 0.8 : 0.5
      const factor = Math.max(0.78, Math.min(1.32, 1 + (rawRatio - 1) * weight))
      seasonalFactorByMonth[mNum] = Math.round(factor * 1000) / 1000
      if (peakMonthNum === null || rawRatio > peakRatio) {
        peakMonthNum = mNum
        peakRatio = rawRatio
      }
      if (lowMonthNum === null || rawRatio < lowRatio) {
        lowMonthNum = mNum
        lowRatio = rawRatio
      }
    }
  }

  const peakMonthShort =
    peakMonthNum !== null && peakRatio >= 1.08
      ? (MONTH_SHORT_NAMES[peakMonthNum - 1] ?? null)
      : null
  const peakMonthDeltaPct =
    peakMonthShort !== null ? Math.round((peakRatio - 1) * 100) : 0
  const lowMonthShort =
    lowMonthNum !== null && lowRatio <= 0.92
      ? (MONTH_SHORT_NAMES[lowMonthNum - 1] ?? null)
      : null

  const totalPlan = input.totalFixedExpense + input.totalFlexGoal
  const fixedSharePct = totalPlan > 0 ? Math.round((input.totalFixedExpense / totalPlan) * 100) : 0
  const flexSharePct = totalPlan > 0 ? Math.max(0, 100 - fixedSharePct) : 0

  let topFlexCategoryKey: string | null = null
  let topFlexCategoryName: string | null = null
  let topFlexMonthlyAvg = 0
  let totalFlexAvg = 0
  for (const cat of input.categories) {
    const key = canonicalCategory(cat.categoryKey)
    if (!key || key.toLowerCase() === "loan" || DEFAULT_FIXED_CATEGORY_KEYS.has(key)) continue
    const avg = Math.max(0, Number(input.recentAvgByKey[key] ?? cat.monthlyAvg) || 0)
    totalFlexAvg += avg
    if (avg > topFlexMonthlyAvg) {
      topFlexMonthlyAvg = roundCents(avg)
      topFlexCategoryKey = key
      topFlexCategoryName = cat.name
    }
  }
  const topFlexSharePct =
    totalFlexAvg > 0 ? Math.round((topFlexMonthlyAvg / totalFlexAvg) * 100) : 0

  return {
    sampleMonths,
    medianExpense,
    minExpense,
    maxExpense,
    volatilityPct,
    consistency,
    trendDirection,
    trendPct,
    fixedSharePct,
    flexSharePct,
    peakMonthShort,
    peakMonthDeltaPct,
    lowMonthShort,
    topFlexCategoryKey,
    topFlexCategoryName,
    topFlexMonthlyAvg,
    topFlexSharePct,
    seasonalFactorByMonth,
  }
}

export function estimateMonthlyIncome(
  monthlySeries: readonly MonthlyPoint[],
  todayISO: string,
  plan: BudgetPlan,
  history: readonly MonthHistory[]
): number {
  if (plan.incomeMode === "custom" && plan.customMonthlyIncome !== null) {
    return roundCents(plan.customMonthlyIncome)
  }
  return detectBonusIncomeMonths(monthlySeries, todayISO, history).regularBaseIncome
}

export function estimateAvgBaselineExpense(
  monthlySeries: readonly MonthlyPoint[],
  todayISO: string,
  history: readonly MonthHistory[],
  fallbackMonthlyExpense: number
): number {
  const curYM = String(todayISO ?? "").slice(0, 7)
  const completedIndices: number[] = []
  for (let i = 0; i < monthlySeries.length; i += 1) {
    const histKey = history[i]?.key
    const isCompleted = histKey ? (!curYM || histKey < curYM) : i < monthlySeries.length - 1
    if (isCompleted && (monthlySeries[i]?.expense ?? 0) > 0) {
      completedIndices.push(i)
    }
  }
  const targetIndices = completedIndices.slice(-3)
  if (targetIndices.length > 0) {
    const total = targetIndices.reduce((sum, idx) => sum + (monthlySeries[idx]?.expense ?? 0), 0)
    return roundCents(total / targetIndices.length)
  }
  return roundCents(fallbackMonthlyExpense)
}

export function computeMaxFlexPool(
  freeCashflow: number,
  minMonthlySaving: number | null
): number {
  const floor = minMonthlySaving !== null ? Math.max(0, minMonthlySaving) : 0
  return Math.max(0, roundCents(freeCashflow - floor))
}

/**
 * Distributes `pool` (exact HK$ dollars) across `categoryKeys`:
 * - Locked categories keep their existing limit unchanged.
 * - Unlocked categories share `max(0, pool - lockedSum)` proportionally to `weightsByKey`
 *   (falling back to equal weights when all unlocked weights are zero), snapped cleanly to
 *   whole $100 increments when possible with exact dollar remainder absorbed into the largest
 *   unlocked share so totals match `pool` without drift.
 */
export function distributeMaxPool(input: {
  categoryKeys: readonly string[]
  pool: number
  currentLimits: Readonly<Record<string, number>>
  lockedKeys: ReadonlySet<string>
  weightsByKey: Readonly<Record<string, number>>
}): Record<string, number> {
  const out: Record<string, number> = {}
  const unlocked: string[] = []
  let lockedSum = 0

  for (const key of input.categoryKeys) {
    const cur = Math.max(0, roundCents(Number(input.currentLimits[key]) || 0))
    if (input.lockedKeys.has(key)) {
      out[key] = cur
      lockedSum = roundCents(lockedSum + cur)
    } else {
      unlocked.push(key)
    }
  }

  if (!unlocked.length) return out

  const available = Math.max(0, roundCents(input.pool - lockedSum))
  if (available <= 0) {
    for (const key of unlocked) out[key] = 0
    return out
  }

  const rawWeights = unlocked.map((key) => Math.max(0, Number(input.weightsByKey[key]) || 0))
  const sumWeights = rawWeights.reduce((acc, w) => acc + w, 0)
  const weights = sumWeights > 0 ? rawWeights : unlocked.map(() => 1)
  const totalW = weights.reduce((acc, w) => acc + w, 0)

  const unit = 100
  const exactShares = weights.map((w) => (available * w) / totalW)
  const floored = exactShares.map((val) => Math.floor(val / unit) * unit)
  let remainingUnits = Math.floor(
    Math.max(0, available - floored.reduce((acc, v) => acc + v, 0)) / unit
  )

  // Distribute remaining full 100-HK$ units to categories with largest fractional remainder
  const order = unlocked
    .map((key, idx) => ({
      key,
      idx,
      frac: exactShares[idx]! - floored[idx]!,
      weight: weights[idx]!,
    }))
    .sort((a, b) => b.frac - a.frac || b.weight - a.weight)

  let cursor = 0
  while (remainingUnits > 0 && order.length > 0) {
    const pick = order[cursor % order.length]!
    floored[pick.idx] = (floored[pick.idx] ?? 0) + unit
    remainingUnits -= 1
    cursor += 1
  }

  unlocked.forEach((key, idx) => {
    out[key] = Math.max(0, floored[idx] ?? 0)
  })
  return out
}

export function scaleLimitsToFit(input: {
  categoryKeys: readonly string[]
  pool: number
  currentLimits: Readonly<Record<string, number>>
  lockedKeys: ReadonlySet<string>
}): Record<string, number> {
  return distributeMaxPool({
    categoryKeys: input.categoryKeys,
    pool: input.pool,
    currentLimits: input.currentLimits,
    lockedKeys: input.lockedKeys,
    weightsByKey: input.currentLimits,
  })
}

export type ProjectionPoint = {
  index: number
  monthKey: string
  label: string
  isCurrentMonth: boolean
  goalValue: number
  avgValue: number
  limitValue: number
  goalMonthlySaving: number
  avgMonthlySaving: number
  limitMonthlySaving: number
  bonusIncome: number
  isBonusMonth: boolean
  behaviorExpense: number
  seasonalFactor: number
}

export type ProjectionLever = {
  categoryKey: string
  title: string
  detail: string
  tone: "green" | "amber" | "red"
}

export type ProjectionSummary = {
  projectedMonthlyIncome: number
  totalFixedExpense: number
  totalFlexGoal: number
  totalFlexLimit: number
  totalGoalExpense: number
  totalLimitExpense: number
  avgBaselineExpense: number
  freeCashflow: number
  minMonthlySaving: number | null
  maxFlexPool: number
  unallocatedMaxPool: number
  meetsMinSavingAtLimit: boolean
  projectedMonthlySavingGoal: number
  projectedMonthlySavingLimit: number
  projectedMonthlySavingAvg: number
  savingRateGoalPct: number
  eomPaceExpense: number
  eomPaceIncome: number
  eomPaceSaving: number
  eomPaceStatus: "ok" | "warn" | "crit"
  hasAnyCustomBudget: boolean
  detectedBonusMonths: DetectedBonusMonth[]
  horizonBonusTotal: number
  horizonBonusCount: number
  expenseBehavior: ExpenseBehaviorInsight
  points: ProjectionPoint[]
  levers: ProjectionLever[]
}

export function buildProjectionSummary(input: {
  categories: readonly ExpenseCategory[]
  catMonthlyHistory: readonly MonthHistory[]
  monthlySeries: readonly MonthlyPoint[]
  regularExpenses: readonly RegularExpense[]
  budgetPlan: BudgetPlan
  totalCash: number
  fallbackMonthlyExpense: number
  todayISO: string
}): ProjectionSummary {
  const {
    categories,
    catMonthlyHistory,
    monthlySeries,
    regularExpenses,
    budgetPlan,
    totalCash,
    fallbackMonthlyExpense,
    todayISO,
  } = input

  const curYM = /^\d{4}-\d{2}-\d{2}$/.test(todayISO) ? todayISO.slice(0, 7) : "2026-11"
  const [yStr, mStr, dStr] = todayISO.split("-")
  const year = Number.parseInt(yStr ?? "2026", 10) || 2026
  const monthIdx = (Number.parseInt(mStr ?? "11", 10) || 11) - 1
  const elapsedDays = Math.max(1, Number.parseInt(dStr ?? "1", 10) || 1)
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate()

  const recentAvgByKey = recentCategoryAvgMap(categories, catMonthlyHistory, todayISO, 3)
  const regFloors = regularFloorByCategory(regularExpenses)
  const curHist = catMonthlyHistory.find((m) => m.key === curYM) ?? catMonthlyHistory[catMonthlyHistory.length - 1]
  const curSeriesIdx = catMonthlyHistory.findIndex((m) => m.key === curYM)
  const curIncomeMTD =
    curSeriesIdx >= 0
      ? monthlySeries[curSeriesIdx]?.income ?? 0
      : monthlySeries[monthlySeries.length - 1]?.income ?? 0

  const bonusAnalysis = detectBonusIncomeMonths(monthlySeries, todayISO, catMonthlyHistory)
  const projectedMonthlyIncome =
    budgetPlan.incomeMode === "custom" && budgetPlan.customMonthlyIncome !== null
      ? roundCents(budgetPlan.customMonthlyIncome)
      : bonusAnalysis.regularBaseIncome
  const avgBaselineExpense = estimateAvgBaselineExpense(
    monthlySeries,
    todayISO,
    catMonthlyHistory,
    fallbackMonthlyExpense
  )

  let totalFixedExpense = 0
  let totalFlexGoal = 0
  let totalFlexLimit = 0
  let eomPaceExpense = 0
  let spentMTDTotal = 0
  let hasAnyCustomBudget =
    budgetPlan.incomeMode === "custom" || budgetPlan.minMonthlySaving !== null

  const leverCandidates: Array<ProjectionLever & { priority: number }> = []

  const paceWeight = Math.min(1, elapsedDays / 7)

  for (const cat of categories) {
    const key = canonicalCategory(cat.categoryKey)
    if (key.toLowerCase() === "loan") continue
    const budget = resolveCategoryBudget(key, budgetPlan)
    if (
      budget.goal !== null ||
      budget.limit !== null ||
      budget.fixedEstimate !== null ||
      budget.mode !== defaultModeForCategory(key)
    ) {
      hasAnyCustomBudget = true
    }

    const recentAvg = recentAvgByKey[key] ?? cat.monthlyAvg
    const regFloor = regFloors[key] ?? 0
    const spentMTD = curHist ? (curHist.spentById[cat.id] ?? 0) : cat.spent
    spentMTDTotal += spentMTD

    const remainingRegular = regularExpenses
      .filter((r) => canonicalCategory(r.category) === key && r.dayOfMonth > elapsedDays)
      .reduce((sum, r) => sum + Math.max(0, Number(r.amount) || 0), 0)

    if (budget.mode === "fixed") {
      const fixedEst =
        budget.fixedEstimate !== null
          ? budget.fixedEstimate
          : regFloor > 0
            ? regFloor
            : recentAvg
      totalFixedExpense += fixedEst
      const catEom = Math.max(spentMTD + remainingRegular, fixedEst)
      eomPaceExpense += catEom
      continue
    }

    const goalCost = budget.goal ?? budget.limit ?? recentAvg
    const limitCost = budget.limit ?? budget.goal ?? recentAvg
    const rollover = computeCategoryRollover({
      categoryId: cat.id,
      budget,
      history: catMonthlyHistory,
      monthKey: curYM,
    })
    const effectiveGoal = budget.goal !== null ? roundCents(budget.goal + rollover) : null
    const effectiveLimit = budget.limit !== null ? roundCents(budget.limit + rollover) : null
    const effectiveGoalCost = roundCents(goalCost + rollover)
    totalFlexGoal += goalCost
    totalFlexLimit += limitCost

    if (NON_LINEAR_PACE_KEYS.has(key)) {
      eomPaceExpense += Math.max(spentMTD + remainingRegular, effectiveGoalCost)
    } else {
      const runRate = (spentMTD / elapsedDays) * daysInMonth
      const blended = paceWeight * runRate + (1 - paceWeight) * effectiveGoalCost
      eomPaceExpense += Math.max(spentMTD, blended)
    }

    if (effectiveLimit !== null && spentMTD > effectiveLimit) {
      const over = roundCents(spentMTD - effectiveLimit)
      leverCandidates.push({
        categoryKey: key,
        title: `${cat.name} over limit`,
        detail: `+${formatHkdInt(over)} this month`,
        tone: "red",
        priority: over + 100000,
      })
    } else if (budget.goal !== null && recentAvg > budget.goal) {
      const monthlyDiff = roundCents(recentAvg - budget.goal)
      const horizonDiff = roundCents(monthlyDiff * budgetPlan.horizonMonths)
      leverCandidates.push({
        categoryKey: key,
        title: `${cat.name} goal`,
        detail: `Saves +${formatHkdInt(horizonDiff)} / ${budgetPlan.horizonMonths}M vs avg`,
        tone: "green",
        priority: horizonDiff,
      })
    } else if (effectiveGoal !== null && spentMTD > effectiveGoal) {
      const over = roundCents(spentMTD - effectiveGoal)
      leverCandidates.push({
        categoryKey: key,
        title: `${cat.name} over goal`,
        detail: `+${formatHkdInt(over)} this month`,
        tone: "amber",
        priority: over + 20000,
      })
    }
  }

  totalFixedExpense = roundCents(totalFixedExpense)
  totalFlexGoal = roundCents(totalFlexGoal)
  totalFlexLimit = roundCents(totalFlexLimit)
  const totalGoalExpense = roundCents(totalFixedExpense + totalFlexGoal)
  const totalLimitExpense = roundCents(totalFixedExpense + totalFlexLimit)
  eomPaceExpense = roundCents(eomPaceExpense)

  const freeCashflow = roundCents(projectedMonthlyIncome - totalFixedExpense)
  const minMonthlySaving = budgetPlan.minMonthlySaving
  const maxFlexPool = computeMaxFlexPool(freeCashflow, minMonthlySaving)
  const unallocatedMaxPool = roundCents(maxFlexPool - totalFlexLimit)
  const projectedMonthlySavingGoal = roundCents(projectedMonthlyIncome - totalGoalExpense)
  const projectedMonthlySavingLimit = roundCents(projectedMonthlyIncome - totalLimitExpense)
  const meetsMinSavingAtLimit =
    minMonthlySaving === null || projectedMonthlySavingLimit >= minMonthlySaving
  const projectedMonthlySavingAvg = roundCents(projectedMonthlyIncome - avgBaselineExpense)
  const savingRateGoalPct =
    projectedMonthlyIncome > 0
      ? Math.round((projectedMonthlySavingGoal / projectedMonthlyIncome) * 1000) / 10
      : 0

  const eomPaceIncome = roundCents(Math.max(curIncomeMTD, projectedMonthlyIncome))
  const eomPaceSaving = roundCents(eomPaceIncome - eomPaceExpense)
  const eomPaceStatus: "ok" | "warn" | "crit" =
    eomPaceExpense > totalLimitExpense
      ? "crit"
      : eomPaceExpense > totalGoalExpense
        ? "warn"
        : "ok"

  const expenseBehavior = analyzeExpenseBehavior({
    monthlySeries,
    catMonthlyHistory,
    categories,
    recentAvgByKey,
    totalFixedExpense,
    totalFlexGoal,
    todayISO,
    fallbackMonthlyExpense,
  })

  const remainingIncomeThisMonth = Math.max(0, eomPaceIncome - curIncomeMTD)
  const remainingExpenseThisMonth = Math.max(0, eomPaceExpense - spentMTDTotal)

  const horizon = budgetPlan.horizonMonths
  const points: ProjectionPoint[] = []
  let goalAcc =
    budgetPlan.basis === "cash"
      ? roundCents(totalCash + remainingIncomeThisMonth - remainingExpenseThisMonth)
      : eomPaceSaving
  let avgAcc = goalAcc
  let limitAcc = goalAcc
  let horizonBonusTotal = 0
  let horizonBonusCount = 0

  for (let k = 0; k <= horizon; k += 1) {
    const iso = addMonthsIso(`${curYM}-01`, k)
    const monthKey = iso.slice(0, 7)
    const monthNum = Number.parseInt(monthKey.slice(5, 7), 10) || 1
    const label = yearMonthToComboLabel(monthKey) ?? monthKey
    const bonusHit = k > 0 ? bonusAnalysis.bonusByMonthNum[monthNum] : undefined
    const bonusIncome = bonusHit ? bonusHit.bonusExtra : 0
    const seasonalFactor = k > 0 ? (expenseBehavior.seasonalFactorByMonth[monthNum] ?? 1) : 1
    const behaviorExpense =
      k === 0 ? eomPaceExpense : roundCents(avgBaselineExpense * seasonalFactor)
    const monthGoalSaving =
      k === 0 ? eomPaceSaving : roundCents(projectedMonthlySavingGoal + bonusIncome)
    const monthAvgSaving =
      k === 0
        ? eomPaceSaving
        : roundCents(projectedMonthlyIncome + bonusIncome - behaviorExpense)
    const monthLimitSaving =
      k === 0 ? eomPaceSaving : roundCents(projectedMonthlySavingLimit + bonusIncome)

    if (k > 0) {
      if (bonusIncome > 0) {
        horizonBonusTotal = roundCents(horizonBonusTotal + bonusIncome)
        horizonBonusCount += 1
      }
      goalAcc = roundCents(goalAcc + monthGoalSaving)
      avgAcc = roundCents(avgAcc + monthAvgSaving)
      limitAcc = roundCents(limitAcc + monthLimitSaving)
    }
    points.push({
      index: k,
      monthKey,
      label,
      isCurrentMonth: k === 0,
      goalValue: goalAcc,
      avgValue: avgAcc,
      limitValue: limitAcc,
      goalMonthlySaving: monthGoalSaving,
      avgMonthlySaving: monthAvgSaving,
      limitMonthlySaving: monthLimitSaving,
      bonusIncome,
      isBonusMonth: bonusIncome > 0,
      behaviorExpense,
      seasonalFactor,
    })
  }

  leverCandidates.sort((a, b) => b.priority - a.priority)
  const levers = leverCandidates.slice(0, 3).map(({ categoryKey, title, detail, tone }) => ({
    categoryKey,
    title,
    detail,
    tone,
  }))

  return {
    projectedMonthlyIncome,
    totalFixedExpense,
    totalFlexGoal,
    totalFlexLimit,
    totalGoalExpense,
    totalLimitExpense,
    avgBaselineExpense,
    freeCashflow,
    minMonthlySaving,
    maxFlexPool,
    unallocatedMaxPool,
    meetsMinSavingAtLimit,
    projectedMonthlySavingGoal,
    projectedMonthlySavingLimit,
    projectedMonthlySavingAvg,
    savingRateGoalPct,
    eomPaceExpense,
    eomPaceIncome,
    eomPaceSaving,
    eomPaceStatus,
    hasAnyCustomBudget,
    detectedBonusMonths: bonusAnalysis.bonusMonths,
    horizonBonusTotal,
    horizonBonusCount,
    expenseBehavior,
    points,
    levers,
  }
}
