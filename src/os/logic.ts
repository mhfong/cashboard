import { CATEGORY_META, CAT_MONTHLY_HISTORY } from "@/os/dummy.ts"
import { addDaysIso, daysBetweenIso, formatHkdInt } from "@/os/format.ts"
import type {
  Bill,
  CreditCard,
  ExpenseCategory,
  Guardrail,
  HealthOverride,
  HealthResult,
  KpiValues,
  MonthlyPoint,
  Thresholds,
  TimelineAction,
  Transaction,
  TxFlow,
  TxRange,
} from "@/os/types.ts"

export function getCardStatementDue(card: CreditCard): number {
  return Math.max(0, Number(card.statementBalance ?? card.unpaidBalance) || 0)
}

export function getCardPostSpent(card: CreditCard): number {
  return Math.max(0, Number(card.postStatementSpent) || 0)
}

export function getCardTotalSpent(card: CreditCard): number {
  return getCardStatementDue(card) + getCardPostSpent(card)
}

export function getCardBorrowDate(card: CreditCard): string | null {
  if (!card || (Number(card.maxBorrowCredit) || 0) <= 0) return null
  return addDaysIso(card.statementDate, 1)
}

export function computeKpis(
  cashAccounts: { balance: number }[],
  investmentAccounts: { balance: number }[],
  creditCards: CreditCard[],
  monthlySeries: MonthlyPoint[],
  borrowLoanBalance: number
): KpiValues {
  const totalCash = cashAccounts.reduce((sum, account) => sum + account.balance, 0)
  const totalInv = investmentAccounts.reduce((sum, account) => sum + account.balance, 0)
  const unpaidCc = creditCards.reduce((sum, card) => sum + getCardTotalSpent(card), 0)
  const latest = monthlySeries[monthlySeries.length - 1] ?? { income: 58000, expense: 31200 }
  return {
    totalCash,
    netBalance: totalCash + totalInv - unpaidCc,
    cashFlow: latest.income - latest.expense - 2000,
    monthlyLoan: unpaidCc + (Number(borrowLoanBalance) || 0),
    investmentBalance: totalInv,
    monthlySaving: Math.max(0, latest.income - latest.expense),
    monthlyExpense: latest.expense,
  }
}

export function getNextUpcomingAction(
  bills: Bill[],
  creditCards: CreditCard[]
): TimelineAction {
  const candidates: TimelineAction[] = []
  for (const bill of bills) {
    if (bill.status !== "Paid") {
      candidates.push({
        title: `Pay ${bill.name}`,
        dueDate: bill.dueDate,
        amount: bill.amount,
        lane: "Bills & Statements",
      })
    }
  }
  for (const card of creditCards) {
    const due = getCardStatementDue(card)
    if (due > 0) {
      candidates.push({
        title: `Settle ${card.name} Statement`,
        dueDate: card.dueDate,
        amount: due,
        lane: "Credit Cards",
      })
    }
  }
  candidates.sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  return (
    candidates[0] ?? {
      title: "Monthly Salary Auto-Split",
      dueDate: "2026-11-28",
      amount: 0,
      lane: "Income",
    }
  )
}

export function evaluateFinancialHealth(input: {
  cashAccounts: { balance: number }[]
  creditCards: CreditCard[]
  monthlySeries: MonthlyPoint[]
  guardrails: Guardrail[]
  thresholds: Thresholds
  healthSimOverride: HealthOverride
  bills: Bill[]
}): HealthResult {
  const totalCash = input.cashAccounts.reduce((sum, account) => sum + account.balance, 0)
  const totalLimit = input.creditCards.reduce(
    (sum, card) => sum + (Number(card.creditLimit) || 0),
    0
  )
  const totalSpent = input.creditCards.reduce((sum, card) => sum + getCardTotalSpent(card), 0)
  const utilPct = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0
  const latest = input.monthlySeries[input.monthlySeries.length - 1] ?? {
    income: 58000,
    expense: 31200,
  }
  const savingsPct =
    latest.income > 0 ? ((latest.income - latest.expense) / latest.income) * 100 : 0
  const isArmed = (id: string) =>
    input.guardrails.find((guardrail) => guardrail.id === id)?.enabled ?? false

  const reasons: string[] = []
  if (isArmed("gr-cash") && totalCash < input.thresholds.minCash) {
    reasons.push(
      `Liquid cash (${formatHkdInt(totalCash)}) is below floor (${formatHkdInt(input.thresholds.minCash)})`
    )
  }
  if (isArmed("gr-exp") && latest.expense > input.thresholds.maxExpense) {
    reasons.push(
      `Monthly expense (${formatHkdInt(latest.expense)}) exceeds cap (${formatHkdInt(input.thresholds.maxExpense)})`
    )
  }
  if (isArmed("gr-util") && utilPct > input.thresholds.maxUtil) {
    reasons.push(
      `Card utilization (${utilPct.toFixed(1)}%) exceeds ${input.thresholds.maxUtil}% cap`
    )
  }
  if (isArmed("gr-sav") && savingsPct < input.thresholds.minSavings) {
    reasons.push(
      `Savings rate (${savingsPct.toFixed(1)}%) is below ${input.thresholds.minSavings}% target`
    )
  }

  let isAtRisk = reasons.length > 0
  if (input.healthSimOverride === "risk") {
    isAtRisk = true
    if (!reasons.length) {
      reasons.push(
        "Simulated liquidity checkpoint breach ahead of upcoming statement due date"
      )
    }
  } else if (input.healthSimOverride === "healthy") {
    isAtRisk = false
  }

  return {
    isAtRisk,
    reasons,
    nextAction: getNextUpcomingAction(input.bills, input.creditCards),
  }
}

export function dueHint(todayISO: string, dueDate: string): string {
  const delta = daysBetweenIso(todayISO, dueDate)
  if (delta === 0) return "today"
  if (delta > 0) return `in ${delta} day${delta === 1 ? "" : "s"}`
  return `${Math.abs(delta)}d overdue`
}

export function categoryMeta(name: string) {
  return CATEGORY_META[name] ?? CATEGORY_META.Others
}

export function comboSeries(series: MonthlyPoint[], range: "6M" | "YTD" | "ALL") {
  if (range === "ALL") return series
  if (range === "6M") return series.slice(-6)
  return series.filter((point) => point.label.endsWith("26"))
}

export function monthCategorySpend(
  categories: ExpenseCategory[],
  monthIndex: number
): ExpenseCategory[] {
  const month = CAT_MONTHLY_HISTORY[monthIndex] ?? CAT_MONTHLY_HISTORY[CAT_MONTHLY_HISTORY.length - 1]
  return categories.map((category) => ({
    ...category,
    spent: month?.spentById[category.id] ?? category.spent,
    baseSpent: month?.spentById[category.id] ?? category.baseSpent,
  }))
}

export function filterTransactions(
  transactions: Transaction[],
  opts: {
    todayISO: string
    range: TxRange
    flow: TxFlow
    search: string
    category: string
    dateStart: string
    dateEnd: string
  }
): Transaction[] {
  const today = opts.todayISO
  const search = opts.search.trim().toLowerCase()
  return transactions.filter((tx) => {
    if (opts.dateStart) {
      const endBound = opts.dateEnd || opts.dateStart
      if (tx.date < opts.dateStart || tx.date > endBound) return false
    } else if (opts.range === "7D") {
      if (tx.date < addDaysIso(today, -7)) return false
    } else if (opts.range === "30D") {
      if (tx.date < addDaysIso(today, -30)) return false
    }
    if (opts.flow === "Expense" && tx.amount >= 0) return false
    if (opts.flow === "Income" && tx.amount <= 0) return false
    if (opts.category !== "All" && tx.category !== opts.category) return false
    if (search) {
      const hay = `${tx.description} ${tx.category} ${tx.source}`.toLowerCase()
      if (!hay.includes(search)) return false
    }
    return true
  })
}

export function billingDueCount(bills: Bill[], creditCards: CreditCard[]): number {
  return (
    bills.filter((bill) => bill.status !== "Paid").length +
    creditCards.filter((card) => getCardStatementDue(card) > 0).length
  )
}

export function nextTxId(transactions: Transaction[]): string {
  const nums = transactions.map((tx) => Number.parseInt(tx.id.replace(/\D/g, ""), 10) || 0)
  const next = Math.max(0, ...nums) + 1
  return `tx-${String(next).padStart(3, "0")}`
}

export function smoothCurvePath(points: { x: number; y: number }[]): string {
  if (!points.length) return ""
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let d = `M ${points[0].x} ${points[0].y}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${cp1x} ${cp1y} ${cp2x} ${cp2y} ${p2.x} ${p2.y}`
  }
  return d
}

export function donutSlicePath(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  start: number,
  end: number
): string {
  const polar = (angle: number, radius: number) => {
    const rad = ((angle - 90) * Math.PI) / 180
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) }
  }
  const large = end - start > 180 ? 1 : 0
  const s1 = polar(start, rOuter)
  const e1 = polar(end, rOuter)
  const s2 = polar(end, rInner)
  const e2 = polar(start, rInner)
  return `M ${s1.x} ${s1.y} A ${rOuter} ${rOuter} 0 ${large} 1 ${e1.x} ${e1.y} L ${s2.x} ${s2.y} A ${rInner} ${rInner} 0 ${large} 0 ${e2.x} ${e2.y} Z`
}

export function treemapLayout(
  items: { id: string; value: number }[],
  width: number,
  height: number
): { id: string; x: number; y: number; w: number; h: number }[] {
  const total = items.reduce((sum, item) => sum + item.value, 0) || 1
  const result: { id: string; x: number; y: number; w: number; h: number }[] = []
  let x = 0
  let y = 0
  let remainingW = width
  let remainingH = height
  let remaining = total
  const sorted = [...items].sort((a, b) => b.value - a.value)
  sorted.forEach((item, index) => {
    const ratio = item.value / remaining
    const horizontal = remainingW >= remainingH
    let w: number
    let h: number
    if (index === sorted.length - 1) {
      w = remainingW
      h = remainingH
    } else if (horizontal) {
      w = remainingW * ratio
      h = remainingH
    } else {
      w = remainingW
      h = remainingH * ratio
    }
    result.push({ id: item.id, x, y, w, h })
    if (horizontal) {
      x += w
      remainingW -= w
    } else {
      y += h
      remainingH -= h
    }
    remaining -= item.value
  })
  return result
}
