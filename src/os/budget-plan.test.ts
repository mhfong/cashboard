import { describe, expect, it } from "vitest"
import {
  autoFillFlexCategories,
  buildProjectionSummary,
  computeCategoryRollover,
  computeMaxFlexPool,
  createEmptyBudgetPlan,
  distributeMaxPool,
  evaluateCategoryStatus,
  normalizeBudgetPlan,
  scaleLimitsToFit,
} from "@/os/budget-plan.ts"
import {
  CAT_MONTHLY_HISTORY,
  DEFAULT_BUDGET_PLAN,
  EXPENSE_CATEGORIES,
  MONTHLY_SERIES,
  TODAY_ISO,
} from "@/os/dummy.ts"

describe("budget-plan", () => {
  it("evaluates Fixed categories calmly without warn/crit thresholds", () => {
    const evalHome = evaluateCategoryStatus({
      categoryKey: "Home",
      spent: 16000,
      monthlyAvg: 17500,
      regularFloor: 14500,
      budget: { mode: "fixed", goal: null, limit: null, fixedEstimate: null },
    })
    expect(evalHome.mode).toBe("fixed")
    expect(evalHome.status).toBe("fixed")
    expect(evalHome.effectiveFixed).toBe(14500)
    expect(evalHome.goalMarkerPct).toBeNull()

    const evalTransport = evaluateCategoryStatus({
      categoryKey: "Transport",
      spent: 1840,
      monthlyAvg: 2000,
      budget: { mode: "fixed", goal: null, limit: null, fixedEstimate: 1850 },
    })
    expect(evalTransport.status).toBe("fixed")
    expect(evalTransport.effectiveFixed).toBe(1850)
  })

  it("evaluates Goal & Limit three-zone statuses and edge cases", () => {
    const ok = evaluateCategoryStatus({
      categoryKey: "Food",
      spent: 5000,
      monthlyAvg: 6000,
      budget: { mode: "budget", goal: 5000, limit: 6500, fixedEstimate: null },
    })
    expect(ok.status).toBe("ok")
    expect(ok.goalMarkerPct).toBeCloseTo((5000 / 6500) * 100, 1)

    const warn = evaluateCategoryStatus({
      categoryKey: "Food",
      spent: 5800,
      monthlyAvg: 6000,
      budget: { mode: "budget", goal: 5000, limit: 6500, fixedEstimate: null },
    })
    expect(warn.status).toBe("warn")

    const crit = evaluateCategoryStatus({
      categoryKey: "Food",
      spent: 7140,
      monthlyAvg: 6000,
      budget: { mode: "budget", goal: 5000, limit: 6500, fixedEstimate: null },
    })
    expect(crit.status).toBe("crit")
    expect(crit.barWidthPct).toBe(100)

    // Goal = 0, Limit = 500 (zero-goal abstinence)
    const zeroGoalClean = evaluateCategoryStatus({
      categoryKey: "Gambling",
      spent: 0,
      monthlyAvg: 1000,
      budget: { mode: "budget", goal: 0, limit: 500, fixedEstimate: null },
    })
    expect(zeroGoalClean.status).toBe("ok")
    expect(zeroGoalClean.ratioPct).toBe(0)

    const zeroGoalWarn = evaluateCategoryStatus({
      categoryKey: "Gambling",
      spent: 200,
      monthlyAvg: 1000,
      budget: { mode: "budget", goal: 0, limit: 500, fixedEstimate: null },
    })
    expect(zeroGoalWarn.status).toBe("warn")
    expect(zeroGoalWarn.ratioPct).toBeNull()

    // Goal = 0, Limit = 0 (strict zero tolerance)
    const zeroZeroCrit = evaluateCategoryStatus({
      categoryKey: "Gambling",
      spent: 50,
      monthlyAvg: 0,
      budget: { mode: "budget", goal: 0, limit: 0, fixedEstimate: null },
    })
    expect(zeroZeroCrit.status).toBe("crit")
  })

  it("normalizes invalid limits below goal, minMonthlySaving, and unknown fields", () => {
    const plan = normalizeBudgetPlan({
      categories: {
        Food: { mode: "budget", goal: 6000, limit: 4000 },
        Loan: { mode: "budget", goal: 1000, limit: 2000 },
      },
      minMonthlySaving: 20000,
      horizonMonths: 99,
      basis: "invalid",
    })
    expect(plan.categories.Food).toEqual({
      mode: "budget",
      goal: 6000,
      limit: 6000,
      fixedEstimate: null,
    })
    expect(plan.categories.Loan).toBeUndefined()
    expect(plan.minMonthlySaving).toBe(20000)
    expect(plan.horizonMonths).toBe(6)
    expect(plan.basis).toBe("savings")
  })

  it("auto-fills only controllable categories and leaves Fixed categories untouched", () => {
    const base = createEmptyBudgetPlan()
    const filled = autoFillFlexCategories(EXPENSE_CATEGORIES, base, {
      Food: 6000,
      Travel: 2000,
      Gambling: 400,
      Home: 14500,
      Transport: 1840,
    })
    expect(filled.categories.Food?.goal).toBe(5400)
    expect(filled.categories.Food?.limit).toBe(6900)
    expect(filled.categories.Gambling?.goal).toBe(0)
    expect(filled.categories.Home).toBeUndefined()
    expect(filled.categories.Transport).toBeUndefined()
  })

  it("distributes and scales exact HK$ max pool while respecting locked categories", () => {
    expect(computeMaxFlexPool(36850, 18550)).toBe(18300)
    expect(computeMaxFlexPool(10000, 15000)).toBe(0)

    const distributed = distributeMaxPool({
      categoryKeys: ["Food", "Travel", "Entertainment"],
      pool: 10000,
      currentLimits: { Food: 4000, Travel: 1000, Entertainment: 1000 },
      lockedKeys: new Set(["Food"]),
      weightsByKey: { Food: 6000, Travel: 2000, Entertainment: 1000 },
    })
    // Food locked at 4000 -> remaining 6000 split 2:1 between Travel (4000) and Entertainment (2000)
    expect(distributed).toEqual({ Food: 4000, Travel: 4000, Entertainment: 2000 })

    const scaled = scaleLimitsToFit({
      categoryKeys: ["Food", "Travel", "Entertainment"],
      pool: 7000,
      currentLimits: { Food: 3000, Travel: 4000, Entertainment: 4000 },
      lockedKeys: new Set(["Food"]),
    })
    // Food stays 3000 -> remaining 4000 split evenly 2000 / 2000
    expect(scaled).toEqual({ Food: 3000, Travel: 2000, Entertainment: 2000 })

    // Odd dollar pool distributes strictly in 100-HK$ units without sub-100 or decimal remainders
    const oddPool = distributeMaxPool({
      categoryKeys: ["Food", "Travel", "Others"],
      pool: 12350.75,
      currentLimits: { Food: 0, Travel: 0, Others: 0 },
      lockedKeys: new Set(),
      weightsByKey: { Food: 6000, Travel: 3000, Others: 1000 },
    })
    expect(oddPool.Food! % 100).toBe(0)
    expect(oddPool.Travel! % 100).toBe(0)
    expect(oddPool.Others! % 100).toBe(0)
    expect(oddPool.Food! + oddPool.Travel! + oddPool.Others!).toBe(12300)
  })

  it("builds multi-scenario savings & cash projections without double counting current month", () => {
    const summary = buildProjectionSummary({
      categories: EXPENSE_CATEGORIES,
      catMonthlyHistory: CAT_MONTHLY_HISTORY,
      monthlySeries: MONTHLY_SERIES.slice(-6),
      regularExpenses: [],
      budgetPlan: DEFAULT_BUDGET_PLAN,
      totalCash: 68400,
      fallbackMonthlyExpense: 32400,
      todayISO: TODAY_ISO,
    })

    // Fixed = 14500 + 2500 + 1850 + 0 = 18850
    expect(summary.totalFixedExpense).toBe(18850)
    // Flex Goal = 5500 + 2000 + 2000 + 2000 + 0 + 1800 = 13300
    expect(summary.totalFlexGoal).toBe(13300)
    // Flex Limit = 6500 + 2500 + 3500 + 2800 + 500 + 2500 = 18300
    expect(summary.totalFlexLimit).toBe(18300)
    expect(summary.totalGoalExpense).toBe(32150)
    expect(summary.totalLimitExpense).toBe(37150)
    // Completed 3M avg income (Aug26 55900, Sep26 54800, Oct26 56400) = 55700
    expect(summary.projectedMonthlyIncome).toBe(55700)
    expect(summary.minMonthlySaving).toBe(18550)
    expect(summary.maxFlexPool).toBe(18300)
    expect(summary.unallocatedMaxPool).toBe(0)
    expect(summary.meetsMinSavingAtLimit).toBe(true)
    expect(summary.points).toHaveLength(7)
    expect(summary.points[0]?.monthKey).toBe("2026-11")
    expect(summary.points[6]?.monthKey).toBe("2027-05")
    expect(summary.points[6]!.goalValue).toBeGreaterThan(summary.points[6]!.limitValue)

    const cashSummary = buildProjectionSummary({
      categories: EXPENSE_CATEGORIES,
      catMonthlyHistory: CAT_MONTHLY_HISTORY,
      monthlySeries: MONTHLY_SERIES.slice(-6),
      regularExpenses: [],
      budgetPlan: { ...DEFAULT_BUDGET_PLAN, basis: "cash" },
      totalCash: 68400,
      fallbackMonthlyExpense: 32400,
      todayISO: TODAY_ISO,
    })
    // In Nov 2026, curIncomeMTD (58000) >= projectedMonthlyIncome (55700), so remainingIncome = 0
    // Current cash is not double-counted with full month salary
    expect(cashSummary.points[0]!.goalValue).toBeLessThanOrEqual(68400)
    expect(cashSummary.points[6]!.goalValue).toBeGreaterThan(68400)
  })

  it("rolls over unused goal across a 3-month default window and respects rolloverMonths=0", () => {
    const budget = { mode: "budget" as const, goal: 2000, limit: 2500, fixedEstimate: null }
    // Aug: 2000 - 1200 = +800; Sep: 2800 - 2150 = +650; Oct: 2650 - 1900 = +750
    const rollover3m = computeCategoryRollover({
      categoryId: "cat-cards",
      budget,
      history: CAT_MONTHLY_HISTORY,
      monthKey: "2026-11",
    })
    expect(rollover3m).toBe(750)

    const ev = evaluateCategoryStatus({
      categoryKey: "Card Collecting",
      spent: 2300,
      monthlyAvg: 1800,
      rollover: rollover3m,
      budget,
    })
    expect(ev.rollover).toBe(750)
    expect(ev.rolloverMonths).toBe(3)
    expect(ev.baseGoal).toBe(2000)
    expect(ev.goal).toBe(2750)
    expect(ev.limit).toBe(3250)
    expect(ev.status).toBe("ok")

    const rolloverOff = computeCategoryRollover({
      categoryId: "cat-cards",
      budget: { ...budget, rolloverMonths: 0 },
      history: CAT_MONTHLY_HISTORY,
      monthKey: "2026-11",
    })
    expect(rolloverOff).toBe(0)
  })

  it("excludes prior bonus month from base monthly income and projects recurring bonus + expense behaviour", () => {
    const series = [
      { label: "Jan26", income: 55000, expense: 30000 },
      { label: "Feb26", income: 55000, expense: 28000 },
      { label: "Mar26", income: 115000, expense: 32000 }, // +60,000 bonus month
      { label: "Apr26", income: 55000, expense: 31000 },
      { label: "May26", income: 55000, expense: 33000 },
      { label: "Jun26", income: 55000, expense: 34000 },
      { label: "Jul26", income: 55000, expense: 35000 },
      { label: "Aug26", income: 55000, expense: 36000 },
      { label: "Sep26", income: 55000, expense: 37000 },
      { label: "Oct26", income: 55000, expense: 42000 }, // peak spend month
      { label: "Nov26", income: 55000, expense: 19000 }, // current partial month
    ]
    const hist = series.map((pt, idx) => ({
      key: `2026-${String(idx + 1).padStart(2, "0")}`,
      label: pt.label,
      spentById: {
        "cat-home": 14500,
        "cat-food": 6500,
        "cat-travel": 2500,
      },
    }))

    const summary = buildProjectionSummary({
      categories: EXPENSE_CATEGORIES,
      catMonthlyHistory: hist,
      monthlySeries: series,
      regularExpenses: [],
      budgetPlan: { ...DEFAULT_BUDGET_PLAN, horizonMonths: 6 },
      totalCash: 68400,
      fallbackMonthlyExpense: 34000,
      todayISO: "2026-11-15",
    })

    // Regular base income stays 55,000 (not distorted by Mar bonus)
    expect(summary.projectedMonthlyIncome).toBe(55000)
    expect(summary.detectedBonusMonths).toHaveLength(1)
    expect(summary.detectedBonusMonths[0]?.monthNum).toBe(3)
    expect(summary.detectedBonusMonths[0]?.bonusExtra).toBe(60000)

    // Mar 2027 falls within 6M horizon (Nov26 -> May27) and includes the +60,000 bonus
    const marPt = summary.points.find((p) => p.monthKey === "2027-03")
    expect(marPt?.isBonusMonth).toBe(true)
    expect(marPt?.bonusIncome).toBe(60000)
    expect(summary.horizonBonusTotal).toBe(60000)
    expect(summary.horizonBonusCount).toBe(1)

    // Expense behaviour captures rising trend, peak month (Oct), and top flex driver (Food)
    expect(summary.expenseBehavior.trendDirection).toBe("rising")
    expect(summary.expenseBehavior.peakMonthShort).toBe("Oct")
    expect(summary.expenseBehavior.topFlexCategoryKey).toBe("Food")
    expect(summary.expenseBehavior.fixedSharePct + summary.expenseBehavior.flexSharePct).toBe(100)
  })
})
