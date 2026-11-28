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
  let d = `M ${points[0].x} ${points[0].y}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i]
    const p1 = points[i + 1]
    if (!p0 || !p1) continue
    const midX = ((p0.x + p1.x) / 2).toFixed(1)
    d += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`
  }
  return d
}

function polarXY(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

export function describeDonutArc(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startDeg: number,
  endDeg: number,
  gapPx = 3.2
): string {
  const span = Math.abs(endDeg - startDeg)
  if (span >= 359.5) {
    const p1 = polarXY(cx, cy, outerR, 0)
    const p2 = polarXY(cx, cy, outerR, 180)
    const p3 = polarXY(cx, cy, innerR, 180)
    const p4 = polarXY(cx, cy, innerR, 0)
    return (
      `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}` +
      ` A ${outerR} ${outerR} 0 1 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}` +
      ` A ${outerR} ${outerR} 0 1 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}` +
      ` M ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}` +
      ` A ${innerR} ${innerR} 0 1 0 ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}` +
      ` A ${innerR} ${innerR} 0 1 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)} Z`
    )
  }

  const dir = endDeg >= startDeg ? 1 : -1
  const halfGap = Math.max(0, gapPx || 0) / 2
  const dOut = Math.min(span * 0.42, (Math.asin(Math.min(0.95, halfGap / outerR)) * 180) / Math.PI)
  const dIn = Math.min(span * 0.42, (Math.asin(Math.min(0.95, halfGap / innerR)) * 180) / Math.PI)

  const oStart = startDeg + dir * dOut
  const oEnd = endDeg - dir * dOut
  const iStart = startDeg + dir * dIn
  const iEnd = endDeg - dir * dIn

  const oSpan = Math.abs(oEnd - oStart)
  const iSpan = Math.abs(iEnd - iStart)
  if (oSpan <= 0.4 || iSpan <= 0.4) return ""

  const cornerR = Math.min(4.5, (outerR - innerR) * 0.25, (oSpan * Math.PI * innerR) / 360)
  const cOutDeg = (cornerR / outerR) * (180 / Math.PI)
  const cInDeg = (cornerR / innerR) * (180 / Math.PI)

  const oS0 = polarXY(cx, cy, outerR - cornerR, oStart)
  const oSC = polarXY(cx, cy, outerR, oStart)
  const oS1 = polarXY(cx, cy, outerR, oStart + dir * cOutDeg)

  const oE0 = polarXY(cx, cy, outerR, oEnd - dir * cOutDeg)
  const oEC = polarXY(cx, cy, outerR, oEnd)
  const oE1 = polarXY(cx, cy, outerR - cornerR, oEnd)

  const iE0 = polarXY(cx, cy, innerR + cornerR, iEnd)
  const iEC = polarXY(cx, cy, innerR, iEnd)
  const iE1 = polarXY(cx, cy, innerR, iEnd - dir * cInDeg)

  const iS0 = polarXY(cx, cy, innerR, iStart + dir * cInDeg)
  const iSC = polarXY(cx, cy, innerR, iStart)
  const iS1 = polarXY(cx, cy, innerR + cornerR, iStart)

  const largeO = Math.abs(oEnd - oStart - 2 * dir * cOutDeg) > 180 ? 1 : 0
  const largeI = Math.abs(iEnd - iStart - 2 * dir * cInDeg) > 180 ? 1 : 0
  const sweepO = dir > 0 ? 1 : 0
  const sweepI = dir > 0 ? 0 : 1

  return [
    "M", oS0.x.toFixed(2), oS0.y.toFixed(2),
    "Q", oSC.x.toFixed(2), oSC.y.toFixed(2), oS1.x.toFixed(2), oS1.y.toFixed(2),
    "A", outerR, outerR, 0, largeO, sweepO, oE0.x.toFixed(2), oE0.y.toFixed(2),
    "Q", oEC.x.toFixed(2), oEC.y.toFixed(2), oE1.x.toFixed(2), oE1.y.toFixed(2),
    "L", iE0.x.toFixed(2), iE0.y.toFixed(2),
    "Q", iEC.x.toFixed(2), iEC.y.toFixed(2), iE1.x.toFixed(2), iE1.y.toFixed(2),
    "A", innerR, innerR, 0, largeI, sweepI, iS0.x.toFixed(2), iS0.y.toFixed(2),
    "Q", iSC.x.toFixed(2), iSC.y.toFixed(2), iS1.x.toFixed(2), iS1.y.toFixed(2),
    "Z",
  ].join(" ")
}

export function donutSlicePath(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  start: number,
  end: number
): string {
  return describeDonutArc(cx, cy, rOuter, rInner, start, end, 3.2)
}

export function computeTreemapRects<T extends { value: number }>(
  items: T[],
  x: number,
  y: number,
  w: number,
  h: number
): { item: T; x: number; y: number; w: number; h: number }[] {
  const rects: { item: T; x: number; y: number; w: number; h: number }[] = []
  const total = items.reduce((sum, item) => sum + item.value, 0)
  if (!total || w <= 0 || h <= 0) return rects

  let rem = items.slice().sort((a, b) => b.value - a.value)
  let cx = x
  let cy = y
  let cw = w
  let ch = h
  let remTotal = total

  while (rem.length > 0) {
    const verticalSplit = cw >= ch
    const shortSide = Math.min(cw, ch)
    const row: T[] = []
    let rowSum = 0
    let bestWorst = Infinity

    for (let i = 0; i < rem.length; i += 1) {
      const candidate = rem[i]
      if (!candidate) break
      const nextSum = rowSum + candidate.value
      const rowArea = (nextSum / remTotal) * (cw * ch)
      const stripThickness = rowArea / shortSide
      let worst = 0
      for (let j = 0; j <= i; j += 1) {
        const cell = rem[j]
        if (!cell) continue
        const itemArea = (cell.value / remTotal) * (cw * ch)
        const itemLen = itemArea / stripThickness
        const ratio = Math.max(stripThickness / itemLen, itemLen / stripThickness)
        if (ratio > worst) worst = ratio
      }
      if (row.length === 0 || worst <= bestWorst) {
        row.push(candidate)
        rowSum = nextSum
        bestWorst = worst
      } else {
        break
      }
    }

    const rowFraction = rowSum / remTotal
    if (verticalSplit) {
      const stripW = cw * rowFraction
      let offsetY = cy
      row.forEach((item) => {
        const itemH = ch * (item.value / rowSum)
        rects.push({ item, x: cx, y: offsetY, w: stripW, h: itemH })
        offsetY += itemH
      })
      cx += stripW
      cw -= stripW
    } else {
      const stripH = ch * rowFraction
      let offsetX = cx
      row.forEach((item) => {
        const itemW = cw * (item.value / rowSum)
        rects.push({ item, x: offsetX, y: cy, w: itemW, h: stripH })
        offsetX += itemW
      })
      cy += stripH
      ch -= stripH
    }

    rem = rem.slice(row.length)
    remTotal -= rowSum
  }

  return rects
}

export function treemapLayout(
  items: { id: string; value: number }[],
  width: number,
  height: number
): { id: string; x: number; y: number; w: number; h: number }[] {
  return computeTreemapRects(items, 0, 0, width, height).map((rect) => ({
    id: rect.item.id,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
  }))
}
