import { CATEGORY_META, CAT_MONTHLY_HISTORY } from "@/os/dummy.ts"
import { addDaysIso, addMonthsIso, daysBetweenIso, formatHkdInt } from "@/os/format.ts"
import { isSupabaseConfigured, newRecordId } from "@/os/supabase.ts"
import type {
  Bill,
  CashAccount,
  CreditCard,
  ExpenseCategory,
  HealthOverride,
  HealthResult,
  KpiValues,
  MonthlyPoint,
  MonthHistory,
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

export function creditCashAccounts(accounts: CashAccount[], amount: number): CashAccount[] {
  if (!accounts.length) {
    return [{ id: "cash-checking", name: "Cash", balance: amount }]
  }
  return accounts.map((account, index) =>
    index === 0 ? { ...account, balance: account.balance + amount } : account
  )
}

export function getCardBorrowDate(card: CreditCard): string | null {
  if (!card || (Number(card.maxBorrowCredit) || 0) <= 0) return null
  return addDaysIso(card.statementDate, 1)
}

export const TIMELINE_RANGE_DAYS = 30
export const TL_COL_EVENT = 86
export const TL_COL_EMPTY = 28

export function upcomingCycleDate(iso: string, todayISO: string): string {
  const date = String(iso ?? "").slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return date
  const horizon = addDaysIso(todayISO, -TIMELINE_RANGE_DAYS)
  let next = date
  for (let i = 0; i < 24 && next < horizon; i += 1) next = addMonthsIso(next, 1)
  return next
}

export function nextIncomeIso(todayISO: string): string {
  const yearMonth = String(todayISO ?? "").slice(0, 8)
  const thisMonth = `${yearMonth}28`
  if (/^\d{4}-\d{2}-\d{2}$/.test(thisMonth) && thisMonth >= todayISO) return thisMonth
  return addMonthsIso(`${yearMonth}28`, 1)
}

export function timelineCycleForCard(card: CreditCard, todayISO: string) {
  const statementDate = upcomingCycleDate(card.statementDate, todayISO)
  const dueDate = upcomingCycleDate(card.dueDate, todayISO)
  const borrowDate =
    (Number(card.maxBorrowCredit) || 0) > 0 ? addDaysIso(statementDate, 1) : null
  return { statementDate, dueDate, borrowDate }
}

export function creditTimelineWindow(todayISO: string) {
  return {
    start: addDaysIso(todayISO, -TIMELINE_RANGE_DAYS),
    days: TIMELINE_RANGE_DAYS * 2 + 1,
  }
}

export function timelineColumnLayout(todayISO: string, eventDates: Iterable<string>) {
  const { start, days } = creditTimelineWindow(todayISO)
  const events = new Set(eventDates)
  const widths = Array.from({ length: days }, (_, i) => {
    const iso = addDaysIso(start, i)
    return iso === todayISO || events.has(iso) ? TL_COL_EVENT : TL_COL_EMPTY
  })
  const offsets: number[] = [0]
  for (const width of widths) offsets.push(offsets[offsets.length - 1]! + width)
  return { start, days, widths, offsets, total: offsets[days]! }
}

export function computeKpis(
  cashAccounts: { balance: number }[],
  investmentAccounts: { balance: number }[],
  creditCards: CreditCard[],
  monthlySeries: MonthlyPoint[],
  borrowLoanBalance: number,
  cashFlowAdjustment = 2000
): KpiValues {
  const totalCash = cashAccounts.reduce((sum, account) => sum + account.balance, 0)
  const totalInv = investmentAccounts.reduce((sum, account) => sum + account.balance, 0)
  const unpaidCc = creditCards.reduce((sum, card) => sum + getCardTotalSpent(card), 0)
  const latest = monthlySeries[monthlySeries.length - 1]
  const income = latest?.income ?? 0
  const expense = latest?.expense ?? 0
  return {
    totalCash,
    netBalance: totalCash + totalInv - unpaidCc,
    cashFlow: latest ? income - expense - cashFlowAdjustment : 0,
    monthlyLoan: unpaidCc + (Number(borrowLoanBalance) || 0),
    investmentBalance: totalInv,
    monthlySaving: latest ? Math.max(0, income - expense) : 0,
    monthlyExpense: expense,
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

export function dueCountdownLabel(daysToDue: number): string {
  if (daysToDue < 0) {
    const overdue = Math.abs(daysToDue)
    return `${overdue}${overdue === 1 ? " day overdue" : " days overdue"}`
  }
  if (daysToDue === 0) return "Due today"
  return `${daysToDue}${daysToDue === 1 ? " day left" : " days left"}`
}

export function evaluateFinancialHealth(input: {
  cashAccounts: { balance: number }[]
  creditCards: CreditCard[]
  healthSimOverride: HealthOverride
  bills: Bill[]
  todayISO: string
}): HealthResult {
  const totalCash = input.cashAccounts.reduce((sum, account) => sum + account.balance, 0)
  const unpaidCards = input.creditCards
    .filter((card) => getCardStatementDue(card) > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const nextCard = unpaidCards[0] ?? null
  const dueAmt = nextCard ? getCardStatementDue(nextCard) : 0
  const totalUnpaidDue = unpaidCards.reduce((sum, card) => sum + getCardStatementDue(card), 0)
  const daysToDue = nextCard ? daysBetweenIso(input.todayISO, nextCard.dueDate) : null
  const isUrgentDue = Boolean(nextCard && daysToDue !== null && daysToDue <= 3)
  const enoughTotal = totalCash >= dueAmt
  const enoughForAllDue = totalCash >= totalUnpaidDue
  const shortfall = Math.max(0, dueAmt - totalCash)

  let isCritical = !enoughTotal || isUrgentDue
  if (input.healthSimOverride === "risk") {
    isCritical = true
  } else if (input.healthSimOverride === "healthy") {
    isCritical = false
  }

  let statusLabel = "Normal · Cash Ready"
  if (isCritical) {
    if (!enoughTotal) statusLabel = "Critical · Cash Shortfall"
    else if (isUrgentDue) statusLabel = "Critical · Due Soon"
    else statusLabel = "Critical · Risk Preview"
  } else if (!nextCard) {
    statusLabel = "Normal · Clear"
  }

  const reasons: string[] = []
  if (isCritical) {
    if (!enoughTotal) reasons.push(`Short ${formatHkdInt(shortfall)} for latest due`)
    else if (isUrgentDue && nextCard) reasons.push(`${nextCard.name} due ${dueCountdownLabel(daysToDue ?? 0)}`)
    else reasons.push("Simulated critical status preview")
  }

  return {
    isAtRisk: isCritical,
    isCritical,
    statusLabel,
    unpaidCards,
    nextCard,
    dueAmt,
    totalUnpaidDue,
    totalCash,
    daysToDue,
    isUrgentDue,
    enoughTotal,
    enoughForAllDue,
    shortfall,
    reasons,
    nextAction: getNextUpcomingAction(input.bills, input.creditCards),
  }
}

export function canonicalCategory(name: string): string {
  const trimmed = String(name ?? "").trim()
  return trimmed.toLowerCase() === "other" ? "Others" : trimmed
}

export function categoryFromLedger(category: string, type: string, description: string): string {
  const isIncome = String(type ?? "").trim().toLowerCase() === "income"
  if (isIncome && /salary/i.test(String(description ?? ""))) return "Salary"
  const folded = canonicalCategory(category)
  return folded.toLowerCase() === "income" ? "Others" : folded
}

export function categoryMeta(name: string) {
  return CATEGORY_META[canonicalCategory(name)] ?? CATEGORY_META.Others
}

export function comboSeries(series: MonthlyPoint[], range: "6M" | "YTD" | "ALL") {
  if (range === "ALL") return series
  if (range === "6M") return series.slice(-6)
  return series.filter((point) => point.label.endsWith("26"))
}

export function monthCategorySpend(
  categories: ExpenseCategory[],
  monthIndex: number,
  history: MonthHistory[] = CAT_MONTHLY_HISTORY
): ExpenseCategory[] {
  const month = history[monthIndex] ?? history[history.length - 1]
  return categories.map((category) => ({
    ...category,
    spent: month?.spentById[category.id] ?? category.spent,
    baseSpent: month?.spentById[category.id] ?? category.baseSpent,
  }))
}

export function comboAxis(peak: number) {
  if (peak <= 65000) {
    return { maxVal: 65000, ticks: [65000, 50000, 35000, 20000, 0] }
  }
  const maxVal = Math.ceil(peak / 20000) * 20000
  const step = maxVal / 4
  return { maxVal, ticks: [maxVal, step * 3, step * 2, step, 0] }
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
    if (
      opts.category !== "All" &&
      canonicalCategory(tx.category) !== canonicalCategory(opts.category)
    ) {
      return false
    }
    if (search) {
      const hay = `${tx.description} ${tx.category} ${tx.source}`.toLowerCase()
      if (!hay.includes(search)) return false
    }
    return true
  })
}

export function nextTxId(transactions: Transaction[]): string {
  if (isSupabaseConfigured()) return newRecordId()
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

export type PasswordChangeResult =
  | { ok: true; password: string }
  | { ok: false; title: string; message: string }

export function validatePasswordChange(input: {
  current: string
  next: string
  confirm: string
  existing: string
}): PasswordChangeResult {
  if (input.current !== input.existing) {
    return {
      ok: false,
      title: "Current password incorrect",
      message: input.existing
        ? "That does not match this preview session"
        : "No password is set yet — leave current password blank",
    }
  }
  if (!input.next) {
    return { ok: false, title: "New password required", message: "Enter a new password" }
  }
  if (input.next.length < 8) {
    return { ok: false, title: "Password too short", message: "Use at least 8 characters" }
  }
  if (input.next !== input.confirm) {
    return {
      ok: false,
      title: "Passwords do not match",
      message: "New password and confirmation must be the same",
    }
  }
  if (input.next === input.existing) {
    return {
      ok: false,
      title: "Choose a different password",
      message: "New password must be different from the current one",
    }
  }
  return { ok: true, password: input.next }
}
