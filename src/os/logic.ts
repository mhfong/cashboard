import { CATEGORY_META, CAT_MONTHLY_HISTORY } from "@/os/dummy.ts"
import { addDaysIso, addMonthsIso, daysBetweenIso, formatHkdInt, toIsoDate } from "@/os/format.ts"
import { canonicalPaymentMethod, isCreditCardPaymentMethod } from "@/os/payment-methods.ts"
import { isSupabaseConfigured, newRecordId } from "@/os/supabase.ts"
import type { ActionHistoryEntry } from "@/os/action-history.ts"
import type {
  Bill,
  ComboRange,
  CreditCard,
  ExpenseCategory,
  HealthResult,
  KpiId,
  KpiValues,
  MonthlyPoint,
  MonthHistory,
  RegularExpense,
  TimelineAction,
  Transaction,
  TxFlow,
  TxStatusFilter,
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

export function swapCreditCardPositions(
  cards: CreditCard[],
  fromId: string,
  toId: string
): CreditCard[] {
  const from = cards.findIndex((card) => card.id === fromId)
  const to = cards.findIndex((card) => card.id === toId)
  if (from < 0 || to < 0 || from === to) return cards
  const swapped = [...cards]
  const first = swapped[from]!
  swapped[from] = swapped[to]!
  swapped[to] = first
  return swapped.map((card, index) => (card.sortOrder === index ? card : { ...card, sortOrder: index }))
}

export type BorrowCheckResult = {
  canBorrow: boolean
  maxBorrow: number
  remainingCredit: number
  borrowedThisMonth: boolean
  unpaidPreviousBorrow: Transaction | null
  reasons: string[]
}

/**
 * Evaluates whether a credit card is allowed to Borrow its max borrow limit:
 * 1. Each calendar month can only borrow 1 time per card (resets on the 1st of the next month,
 *    even if a previous month's borrow is still Pending).
 * 2. Each borrow uses the card's full `maxBorrowCredit`.
 * 3. Remaining card credit (`creditLimit - totalSpent`) must cover `maxBorrowCredit`.
 */
export function evaluateCardBorrow(
  card: CreditCard,
  transactions: readonly Transaction[],
  todayISO: string
): BorrowCheckResult {
  const maxBorrow = Math.max(0, Number(card.maxBorrowCredit) || 0)
  const remainingCredit = (Number(card.creditLimit) || 0) - getCardTotalSpent(card)
  const currentMonth = String(todayISO ?? "").slice(0, 7)
  const cardKey = canonicalPaymentMethod(card.name).toLowerCase()

  let thisMonthTx: Transaction | null = null
  let unpaidPreviousBorrow: Transaction | null = null
  let hasPreviousMonthLoan = false

  for (const tx of transactions) {
    if (canonicalCategory(tx.category).toLowerCase() !== "loan") continue
    if (Math.abs(Number(tx.amount) || 0) <= 0) continue
    const sameCard =
      (card.accountId && tx.accountId && tx.accountId === card.accountId) ||
      canonicalPaymentMethod(tx.source).toLowerCase() === cardKey
    if (!sameCard) continue
    const txMonth = String(tx.date ?? "").slice(0, 7)
    if (currentMonth && txMonth === currentMonth) {
      if (!thisMonthTx || tx.date > thisMonthTx.date) thisMonthTx = tx
    } else if (currentMonth && txMonth < currentMonth) {
      hasPreviousMonthLoan = true
      if (String(tx.status ?? "").trim().toLowerCase() === "pending") {
        if (!unpaidPreviousBorrow || tx.date > unpaidPreviousBorrow.date) {
          unpaidPreviousBorrow = tx
        }
      }
    }
  }

  const borrowedThisMonth = thisMonthTx
    ? true
    : hasPreviousMonthLoan
      ? false
      : Boolean(card.borrowedThisCycle)
  const reasons: string[] = []

  if (maxBorrow <= 0) {
    reasons.push("No borrow limit")
  } else {
    if (borrowedThisMonth) {
      reasons.push(thisMonthTx ? `Used 1/1 (${thisMonthTx.date})` : "Used 1/1 this month")
    }
    if (remainingCredit < maxBorrow) {
      reasons.push(`Credit low (${formatHkdInt(Math.max(0, remainingCredit))} / ${formatHkdInt(maxBorrow)})`)
    }
  }

  return {
    canBorrow: reasons.length === 0,
    maxBorrow,
    remainingCredit,
    borrowedThisMonth,
    unpaidPreviousBorrow,
    reasons,
  }
}

export function borrowDescriptionForCard(cardName: string): string {
  const raw = String(cardName ?? "").trim()
  const lower = raw.toLowerCase()
  if (lower.includes("dbs")) return "DBS Max Borrow Cash"
  if (lower.includes("hsbc")) return "Payme Max Borrow Cash"
  if (lower.includes("mox")) return "MOX Max Borrow Cash"
  if (lower === "sc" || lower.startsWith("sc ") || lower.includes("standard chartered") || lower.includes("cathay")) {
    return "SC Pay Max Borrow Cash"
  }
  return `${raw || "Card"} Max Borrow Cash`
}

export function clampDayOfMonth(day: number | null | undefined, fallback = 1): number {
  const n = Math.trunc(Number(day) || fallback)
  return Math.min(31, Math.max(1, n))
}

export function dayOfMonthFromIso(iso: string | null | undefined, fallback = 1): number {
  const part = Number.parseInt(String(iso ?? "").slice(8, 10), 10)
  return Number.isFinite(part) && part >= 1 && part <= 31 ? part : clampDayOfMonth(fallback)
}

function clampedMonthDateIso(year: number, monthZeroBased: number, dayOfMonth: number): string {
  const dt = new Date(year, monthZeroBased, 1)
  const lastDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate()
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, "0")
  const d = String(Math.min(clampDayOfMonth(dayOfMonth), lastDay)).padStart(2, "0")
  return `${y}-${m}-${d}`
}

/**
 * Resolves the active cycle's `statementDate` and `dueDate` from fixed monthly
 * day numbers (`1..31`), advancing both by +1 month when `paidThisCycle` is true.
 */
export function resolveCardCycleDates(
  statementDay: number,
  dueDay: number,
  paidThisCycle: boolean,
  todayISO: string
): { statementDate: string; dueDate: string } {
  const sDay = clampDayOfMonth(statementDay, 1)
  const dDay = clampDayOfMonth(dueDay, 15)
  const [yRaw, mRaw] = String(todayISO || "2026-01-01").split("-")
  const year = Number.parseInt(yRaw ?? "2026", 10) || 2026
  const monthIdx = (Number.parseInt(mRaw ?? "1", 10) || 1) - 1

  const cutThisMonth = clampedMonthDateIso(year, monthIdx, sDay)
  const baseCutMonth = todayISO >= cutThisMonth ? monthIdx : monthIdx - 1
  const baseDueMonth = dDay < sDay ? baseCutMonth + 1 : baseCutMonth
  const offset = paidThisCycle ? 1 : 0

  return {
    statementDate: clampedMonthDateIso(year, baseCutMonth + offset, sDay),
    dueDate: clampedMonthDateIso(year, baseDueMonth + offset, dDay),
  }
}

export type ReconcileCardOptions = {
  transactions?: readonly Transaction[]
  actionHistory?: readonly ActionHistoryEntry[]
}

function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function latestPaidDateForCard(card: CreditCard, actionHistory?: readonly ActionHistoryEntry[]): string {
  let latest = /^\d{4}-\d{2}-\d{2}$/.test(String(card.lastPaidDate ?? "").slice(0, 10))
    ? String(card.lastPaidDate).slice(0, 10)
    : ""
  if (!actionHistory?.length) return latest
  for (const entry of actionHistory) {
    if (entry.status !== "applied" || entry.action.type !== "card-pay") continue
    if (entry.action.nextCard.id !== card.id) continue
    const candidate = String(entry.action.nextCard.lastPaidDate ?? entry.createdAt ?? "").slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(candidate) && candidate > latest) {
      latest = candidate
    }
  }
  return latest
}

/**
 * Clears stale `paidThisCycle` flags once the calendar advances past the next
 * statement cut date, and re-buckets `statementBalance` / `postStatementSpent`
 * when pending transactions account for the card's full balance but drifted
 * across a changed `statementDate`.
 */
export function reconcilePaidCardCycles(
  cards: readonly CreditCard[],
  todayISO: string,
  options: ReconcileCardOptions = {}
): { cards: CreditCard[]; changed: boolean } {
  const { transactions, actionHistory } = options
  let changed = false
  const next = cards.map((card) => {
    let current = card
    let cardChanged = false

    const paidDate = latestPaidDateForCard(card, actionHistory)
    if (card.paidThisCycle) {
      const sDay = clampDayOfMonth(card.statementDay ?? dayOfMonthFromIso(card.statementDate, 1), 1)
      const dDay = clampDayOfMonth(card.dueDay ?? dayOfMonthFromIso(card.dueDate, 15), 15)
      const cutNow = resolveCardCycleDates(sDay, dDay, false, todayISO)
      let shouldResetPaid = false
      if (paidDate) {
        const cutAtPay = resolveCardCycleDates(sDay, dDay, false, paidDate).statementDate
        shouldResetPaid = cutNow.statementDate > cutAtPay
      } else if (transactions?.length) {
        const cardKey = canonicalPaymentMethod(card.name).toLowerCase()
        shouldResetPaid = transactions.some((tx) => {
          if (String(tx.status ?? "").trim().toLowerCase() !== "pending") return false
          const sameCard =
            (card.accountId && tx.accountId && tx.accountId === card.accountId) ||
            canonicalPaymentMethod(tx.source).toLowerCase() === cardKey
          return sameCard && Boolean(tx.date) && tx.date <= cutNow.statementDate
        })
      }
      if (shouldResetPaid) {
        current = {
          ...current,
          paidThisCycle: false,
          statementDate: cutNow.statementDate,
          dueDate: cutNow.dueDate,
        }
        cardChanged = true
      } else {
        const expected = resolveCardCycleDates(sDay, dDay, true, todayISO)
        if (current.statementDate !== expected.statementDate || current.dueDate !== expected.dueDate) {
          current = {
            ...current,
            statementDate: expected.statementDate,
            dueDate: expected.dueDate,
          }
          cardChanged = true
        }
      }
    }

    if (transactions?.length) {
      const cutDate = current.statementDate.trim()
      const cardKey = canonicalPaymentMethod(current.name).toLowerCase()
      let beforeOwed = 0
      let afterOwed = 0
      for (const tx of transactions) {
        if (String(tx.status ?? "").trim().toLowerCase() !== "pending") continue
        const sameCard =
          (current.accountId && tx.accountId && tx.accountId === current.accountId) ||
          canonicalPaymentMethod(tx.source).toLowerCase() === cardKey
        if (!sameCard) continue
        const owed = -(Number(tx.amount) || 0)
        if (!cutDate || tx.date <= cutDate) beforeOwed += owed
        else afterOwed += owed
      }
      beforeOwed = roundCents(beforeOwed)
      afterOwed = roundCents(afterOwed)
      const txTotal = roundCents(beforeOwed + afterOwed)
      const cardStmt = Number(current.statementBalance) || 0
      const cardPost = Number(current.postStatementSpent) || 0
      const cardTotal = roundCents(cardStmt + cardPost)
      if (
        beforeOwed >= 0 &&
        afterOwed >= 0 &&
        Math.abs(cardTotal - txTotal) <= 0.01 &&
        (Math.abs(cardStmt - beforeOwed) > 0.01 || Math.abs(cardPost - afterOwed) > 0.01)
      ) {
        current = {
          ...current,
          statementBalance: beforeOwed,
          postStatementSpent: afterOwed,
          unpaidBalance: txTotal,
        }
        cardChanged = true
      }
    }

    if (cardChanged) changed = true
    return current
  })
  return { cards: changed ? next : [...cards], changed }
}

export const TIMELINE_RANGE_DAYS = 60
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

/**
 * Returns `incomeDay` (default 28, clamped to the month's last day) in `(year, monthIndex)`,
 * shifted back 1 day at a time until it falls on a weekday (Mon–Fri).
 */
export function monthlyIncomeDateForMonth(year: number, monthIndex: number, incomeDay = 28): string {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate()
  const day = Math.min(clampDayOfMonth(incomeDay, 28), lastDay)
  const dt = new Date(year, monthIndex, day)
  while (dt.getDay() === 0 || dt.getDay() === 6) {
    dt.setDate(dt.getDate() - 1)
  }
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, "0")
  const d = String(dt.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

/** Returns all weekday-adjusted monthly income dates falling within `[startISO, startISO + days - 1]`. */
export function incomeDatesInWindow(startISO: string, days: number, incomeDay = 28): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startISO) || days <= 0) return []
  const endISO = addDaysIso(startISO, days - 1)
  const [sy, sm] = startISO.split("-").map((part) => Number.parseInt(part, 10))
  const [ey, em] = endISO.split("-").map((part) => Number.parseInt(part, 10))
  if (!sy || !sm || !ey || !em) return []
  const results: string[] = []
  let year = sy
  let monthIdx = sm - 1
  while (year < ey || (year === ey && monthIdx <= em - 1)) {
    const iso = monthlyIncomeDateForMonth(year, monthIdx, incomeDay)
    if (iso >= startISO && iso <= endISO) results.push(iso)
    monthIdx += 1
    if (monthIdx > 11) {
      monthIdx = 0
      year += 1
    }
  }
  return results
}

export function regularExpenseDateForMonth(
  year: number,
  monthIndex: number,
  dayOfMonth: number
): string {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const clamped = Math.min(clampDayOfMonth(dayOfMonth, 1), daysInMonth)
  return toIsoDate(new Date(year, monthIndex, clamped))
}

export function regularExpenseDatesInWindow(
  startISO: string,
  days: number,
  expenses: readonly RegularExpense[]
): Map<string, RegularExpense[]> {
  const map = new Map<string, RegularExpense[]>()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startISO) || days <= 0 || expenses.length === 0) {
    return map
  }
  const endISO = addDaysIso(startISO, days - 1)
  const [sy, sm] = startISO.split("-").map((part) => Number.parseInt(part, 10))
  const [ey, em] = endISO.split("-").map((part) => Number.parseInt(part, 10))
  if (!sy || !sm || !ey || !em) return map
  let year = sy
  let monthIdx = sm - 1
  while (year < ey || (year === ey && monthIdx <= em - 1)) {
    for (const item of expenses) {
      const iso = regularExpenseDateForMonth(year, monthIdx, item.dayOfMonth)
      if (iso >= startISO && iso <= endISO) {
        const list = map.get(iso)
        if (list) list.push(item)
        else map.set(iso, [item])
      }
    }
    monthIdx += 1
    if (monthIdx > 11) {
      monthIdx = 0
      year += 1
    }
  }
  return map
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

export function timelineColumnLayout(
  todayISO: string,
  eventDates: Iterable<string>,
  maxEventsPerDate?: ReadonlyMap<string, number>,
  options?: { eventWidth?: number; emptyWidth?: number }
) {
  const eventW = options?.eventWidth ?? TL_COL_EVENT
  const emptyW = options?.emptyWidth ?? TL_COL_EMPTY
  const { start, days } = creditTimelineWindow(todayISO)
  const events = new Set(eventDates)
  const widths = Array.from({ length: days }, (_, i) => {
    const iso = addDaysIso(start, i)
    const count = maxEventsPerDate?.get(iso) ?? 0
    if (count > 1) return count * eventW
    return iso === todayISO || events.has(iso) ? eventW : emptyW
  })
  const offsets: number[] = [0]
  for (const width of widths) offsets.push(offsets[offsets.length - 1]! + width)
  return { start, days, widths, offsets, total: offsets[days]! }
}

function sumUnpaidPendingExpenses(
  transactions: Pick<Transaction, "category" | "status" | "amount">[],
  loanFilter: "all" | "only-loan" | "exclude-loan" = "all"
): number {
  let total = 0
  for (const tx of transactions) {
    const isLoan = canonicalCategory(tx.category).toLowerCase() === "loan"
    if (loanFilter === "only-loan" && !isLoan) continue
    if (loanFilter === "exclude-loan" && isLoan) continue
    if (String(tx.status ?? "").trim().toLowerCase() !== "pending") continue
    const amount = Number(tx.amount) || 0
    if (amount >= 0) continue
    total += Math.abs(amount)
  }
  return Math.round((total + Number.EPSILON) * 100) / 100
}

/** Sums unpaid (`Pending`) expense amounts in the `Loan` category. */
export function totalUnpaidLoan(
  transactions: Pick<Transaction, "category" | "status" | "amount">[]
): number {
  return sumUnpaidPendingExpenses(transactions, "only-loan")
}

export function computeKpis(
  cashAccounts: { balance: number }[],
  investmentAccounts: { balance: number }[],
  creditCards: CreditCard[],
  monthlySeries: MonthlyPoint[],
  borrowLoanBalance: number,
  cashFlowAdjustment = 2000,
  transactions: Pick<Transaction, "category" | "status" | "amount">[] = []
): KpiValues {
  const totalCash = cashAccounts.reduce((sum, account) => sum + account.balance, 0)
  const totalInv = investmentAccounts.reduce((sum, account) => sum + account.balance, 0)
  const unpaidCc = creditCards.reduce((sum, card) => sum + getCardTotalSpent(card), 0)
  const totalLoan = totalUnpaidLoan(transactions)
  const monthCount = monthlySeries.length
  const totalExpense = monthlySeries.reduce((sum, point) => sum + point.expense, 0)
  const totalNet = monthlySeries.reduce((sum, point) => sum + (point.income - point.expense), 0)
  void cashFlowAdjustment
  return {
    totalCash,
    netBalance: totalCash + totalInv - unpaidCc,
    cashFlow: totalCash,
    monthlyLoan: unpaidCc + (Number(borrowLoanBalance) || 0),
    totalDebt: unpaidCc,
    totalLoan,
    investmentBalance: totalInv,
    monthlySaving: monthCount ? Math.max(0, totalNet / monthCount) : 0,
    monthlyExpense: monthCount ? totalExpense / monthCount : 0,
  }
}

export type KpiDelta = { pct: number; up: boolean }

export function pctDelta(current: number, previous: number): KpiDelta {
  if (previous === 0) {
    if (current === 0) return { pct: 0, up: true }
    return { pct: current > 0 ? 100 : -100, up: current >= 0 }
  }
  const raw = ((current - previous) / Math.abs(previous)) * 100
  const pct = Math.round(raw * 10) / 10
  return { pct: Object.is(pct, -0) ? 0 : pct, up: pct >= 0 }
}

export function currentMonthExpense(
  transactions: Pick<Transaction, "date" | "category" | "amount" | "excludeFromChart">[],
  todayISO: string
): number {
  const curYM = String(todayISO ?? "").slice(0, 7)
  if (!/^\d{4}-\d{2}$/.test(curYM)) return 0
  let total = 0
  for (const tx of transactions) {
    if (String(tx.date ?? "").slice(0, 7) !== curYM) continue
    const amt = Number(tx.amount) || 0
    if (amt >= 0) continue
    const cat = canonicalCategory(tx.category)
    if (tx.excludeFromChart || isExcludedKpiCategory(cat)) continue
    total += Math.abs(amt)
  }
  return total
}

/**
 * Computes percentage change vs last month for all 6 Dashboard KPIs
 * directly from the `transactions` ledger and current KPI values.
 */
export function computeKpiDeltas(
  kpis: KpiValues,
  transactions: Pick<Transaction, "date" | "category" | "status" | "amount" | "excludeFromChart">[],
  todayISO: string
): Record<KpiId, KpiDelta> {
  const curYM = String(todayISO ?? "").slice(0, 7)
  const prevYM = /^\d{4}-\d{2}$/.test(curYM) ? addMonthsIso(`${curYM}-01`, -1).slice(0, 7) : ""

  const byMonth = new Map<string, { income: number; expense: number }>()
  let curMonthTxNet = 0
  let curMonthInvNet = 0

  for (const tx of transactions) {
    const ym = String(tx.date ?? "").slice(0, 7)
    if (!/^\d{4}-\d{2}$/.test(ym) || (curYM && ym > curYM)) continue
    const amt = Number(tx.amount) || 0
    const cat = canonicalCategory(tx.category)
    const catLower = cat.toLowerCase()

    if (ym === curYM) {
      if (catLower === "ibkr deposit") curMonthInvNet += Math.abs(amt)
      else if (catLower === "ibkr withdrawal") curMonthInvNet -= Math.abs(amt)
      if (!tx.excludeFromChart && !isExcludedKpiCategory(cat)) {
        curMonthTxNet += amt
      }
    }

    if (tx.excludeFromChart || isExcludedKpiCategory(cat)) continue
    const rec = byMonth.get(ym) ?? { income: 0, expense: 0 }
    if (amt > 0) rec.income += amt
    else if (amt < 0) rec.expense += Math.abs(amt)
    byMonth.set(ym, rec)
  }

  const curMonth = byMonth.get(curYM) ?? { income: 0, expense: 0 }

  const curMonthTxs = transactions.filter((tx) => String(tx.date ?? "").slice(0, 7) === curYM)
  const curMonthLoanAdded = totalUnpaidLoan(curMonthTxs)
  const nonLoanTotalDebt = Math.max(0, kpis.totalDebt - kpis.totalLoan)
  const curMonthDebtAdded = sumUnpaidPendingExpenses(curMonthTxs, "exclude-loan")
  const prevTotalDebt = Math.max(0, nonLoanTotalDebt - curMonthDebtAdded)

  const curMonthCashDelta = curMonth.income - curMonth.expense + curMonthLoanAdded - curMonthInvNet
  const prevTotalCash = kpis.totalCash - curMonthCashDelta

  const monthsUpToCur = [...byMonth.entries()].filter(([ym]) => ym <= curYM)
  const monthsUpToPrev = [...byMonth.entries()].filter(([ym]) => ym <= prevYM)

  const avgSaving = (entries: [string, { income: number; expense: number }][]) => {
    if (!entries.length) return 0
    const totalNet = entries.reduce((sum, [, m]) => sum + (m.income - m.expense), 0)
    return Math.max(0, totalNet / entries.length)
  }
  const avgExpense = (entries: [string, { income: number; expense: number }][]) => {
    if (!entries.length) return 0
    const totalExp = entries.reduce((sum, [, m]) => sum + m.expense, 0)
    return totalExp / entries.length
  }

  const prevNetBalance = kpis.netBalance - curMonthTxNet
  const prevInvestmentBalance = kpis.investmentBalance - curMonthInvNet

  return {
    "net-balance": pctDelta(kpis.netBalance, prevNetBalance),
    "cash-flow": pctDelta(kpis.totalCash, prevTotalCash),
    "monthly-loan": pctDelta(nonLoanTotalDebt, prevTotalDebt),
    "investment-balance": pctDelta(kpis.investmentBalance, prevInvestmentBalance),
    "monthly-saving": pctDelta(avgSaving(monthsUpToCur), avgSaving(monthsUpToPrev)),
    "monthly-expense": pctDelta(avgExpense(monthsUpToCur), avgExpense(monthsUpToPrev)),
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

function estimateFutureMonthlyIncome(
  transactions: readonly Transaction[],
  todayISO: string,
  dueDate: string | null,
  incomeDay: number
): number {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(todayISO)) return 0
  const [year, month] = todayISO.split("-").map((part) => Number.parseInt(part, 10))
  if (!year || !month) return 0
  const currentMonth = todayISO.slice(0, 7)

  const salaryTxs = transactions.filter(
    (tx) => canonicalCategory(tx.category).toLowerCase() === "salary" && (Number(tx.amount) || 0) > 0
  )
  if (salaryTxs.length === 0) return 0

  const scheduledFuture = salaryTxs.filter(
    (tx) => tx.date.slice(0, 7) === currentMonth && tx.date > todayISO && tx.date <= dueDate
  )
  if (scheduledFuture.length > 0) {
    return scheduledFuture.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0)
  }

  const receivedThisMonth = salaryTxs.some(
    (tx) => tx.date.slice(0, 7) === currentMonth && tx.date <= todayISO
  )
  if (receivedThisMonth) return 0

  const thisMonthIncomeDate = monthlyIncomeDateForMonth(year, month - 1, incomeDay)
  if (thisMonthIncomeDate <= todayISO || thisMonthIncomeDate > dueDate) return 0

  let latestMonth = ""
  for (const tx of salaryTxs) {
    const m = tx.date.slice(0, 7)
    if (m < currentMonth && m > latestMonth) latestMonth = m
  }
  if (!latestMonth) return 0
  return salaryTxs
    .filter((tx) => tx.date.slice(0, 7) === latestMonth)
    .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0)
}

export function evaluateFinancialHealth(input: {
  cashAccounts: { balance: number }[]
  creditCards: CreditCard[]
  bills: Bill[]
  transactions?: readonly Transaction[]
  incomeDay?: number
  todayISO: string
}): HealthResult {
  const totalCash = input.cashAccounts.reduce((sum, account) => sum + account.balance, 0)
  const transactions = input.transactions ?? []
  const availableBorrow = input.creditCards.reduce((sum, card) => {
    const check = evaluateCardBorrow(card, transactions, input.todayISO)
    return check.canBorrow ? sum + check.maxBorrow : sum
  }, 0)
  const unpaidCards = input.creditCards
    .filter((card) => getCardStatementDue(card) > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const nextCard = unpaidCards[0] ?? null
  const dueAmt = nextCard ? getCardStatementDue(nextCard) : 0
  const expectedIncome = estimateFutureMonthlyIncome(
    transactions,
    input.todayISO,
    nextCard?.dueDate ?? null,
    input.incomeDay ?? 28
  )
  const effectiveCash = totalCash + expectedIncome + availableBorrow
  const totalUnpaidDue = unpaidCards.reduce((sum, card) => sum + getCardStatementDue(card), 0)
  const daysToDue = nextCard ? daysBetweenIso(input.todayISO, nextCard.dueDate) : null
  const isUrgentDue = unpaidCards.some((card) => daysBetweenIso(input.todayISO, card.dueDate) <= 3)
  const enoughTotal = totalCash >= dueAmt
  const enoughWithIncome = totalCash + expectedIncome >= dueAmt
  const enoughWithBorrow = effectiveCash >= dueAmt
  const enoughForAllDue = totalCash >= totalUnpaidDue
  const shortfall = Math.max(0, dueAmt - totalCash)
  const shortfallWithBorrow = Math.max(0, dueAmt - effectiveCash)

  const isCritical = Boolean(nextCard) && (!enoughWithBorrow || isUrgentDue)

  let statusLabel = "Healthy · Clear"
  if (isCritical) {
    statusLabel = !enoughWithBorrow ? "Critical · Cash Shortfall" : "Critical · Due Soon"
  } else if (nextCard) {
    statusLabel = enoughTotal
      ? "Healthy · Cash Ready"
      : enoughWithIncome
        ? "Healthy · Income Ready"
        : "Healthy · Borrow Ready"
  }

  const reasons: string[] = []
  if (isCritical) {
    if (!enoughWithBorrow) {
      if (expectedIncome > 0 && availableBorrow > 0) {
        reasons.push(`Short ${formatHkdInt(shortfallWithBorrow)} even with income & borrow`)
      } else if (expectedIncome > 0) {
        reasons.push(`Short ${formatHkdInt(shortfallWithBorrow)} even with income`)
      } else if (availableBorrow > 0) {
        reasons.push(`Short ${formatHkdInt(shortfallWithBorrow)} even with borrow`)
      } else {
        reasons.push(`Short ${formatHkdInt(shortfallWithBorrow)} for latest due`)
      }
    } else if (isUrgentDue && nextCard) {
      reasons.push(`${nextCard.name} due ${dueCountdownLabel(daysToDue ?? 0)}`)
    }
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
    expectedIncome,
    availableBorrow,
    effectiveCash,
    daysToDue,
    isUrgentDue,
    enoughTotal,
    enoughWithBorrow,
    enoughForAllDue,
    shortfall,
    shortfallWithBorrow,
    reasons,
    nextAction: getNextUpcomingAction(input.bills, input.creditCards),
  }
}

export function canonicalCategory(name: string): string {
  const trimmed = String(name ?? "").trim()
  return trimmed.toLowerCase() === "other" ? "Others" : trimmed
}

export function isExcludedKpiCategory(category: string | null | undefined): boolean {
  const key = canonicalCategory(category ?? "").toLowerCase()
  return key === "loan" || key.includes("withdrawal") || key.includes("deposit")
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

export function comboSeries(series: MonthlyPoint[], range: ComboRange, todayISO?: string) {
  if (range === "ALL") return series
  if (range === "12M") return series.slice(-12)
  const yy = /^\d{4}/.test(String(todayISO ?? "")) ? String(todayISO).slice(2, 4) : "26"
  return series.filter((point) => point.label.endsWith(yy))
}

export function comboSeriesWindow(
  series: MonthlyPoint[],
  range: ComboRange,
  todayISO?: string,
  offset = 0
): {
  points: MonthlyPoint[]
  offset: number
  maxOffset: number
} {
  if (range === "ALL") {
    return { points: series, offset: 0, maxOffset: 0 }
  }
  if (range === "12M") {
    const maxOffset = Math.max(0, series.length - 12)
    const clamped = Math.max(0, Math.min(maxOffset, Math.trunc(Number(offset) || 0)))
    const end = series.length - clamped
    const start = Math.max(0, end - 12)
    return {
      points: series.slice(start, end),
      offset: clamped,
      maxOffset,
    }
  }
  const todayYY = /^\d{4}/.test(String(todayISO ?? "")) ? String(todayISO).slice(2, 4) : "26"
  const years: string[] = []
  for (const point of series) {
    const match = /(\d{2})$/.exec(point.label)
    const yy = match?.[1]
    if (!yy || yy > todayYY) continue
    if (!years.includes(yy)) years.push(yy)
  }
  if (!years.length) {
    return { points: [], offset: 0, maxOffset: 0 }
  }
  const maxOffset = Math.max(0, years.length - 1)
  const clamped = Math.max(0, Math.min(maxOffset, Math.trunc(Number(offset) || 0)))
  const targetYY = years[years.length - 1 - clamped] ?? todayYY
  return {
    points: series.filter((point) => point.label.endsWith(targetYY)),
    offset: clamped,
    maxOffset,
  }
}

export function monthCategorySpend(
  categories: ExpenseCategory[],
  monthIndex: number,
  history: MonthHistory[] = CAT_MONTHLY_HISTORY
): ExpenseCategory[] {
  const month = history[monthIndex] ?? history[history.length - 1]
  return categories.map((category) => ({
    ...category,
    spent: month ? (month.spentById[category.id] ?? 0) : category.spent,
    baseSpent: month ? (month.spentById[category.id] ?? 0) : category.baseSpent,
  }))
}

export function monthCategoryIncome(
  transactions: Transaction[],
  monthKey: string
) {
  const byCategory = new Map<string, { earned: number; total: number }>()
  const incomeMonths = new Set<string>()
  for (const tx of transactions) {
    if (tx.amount <= 0 || tx.excludeFromChart || isExcludedKpiCategory(tx.category)) continue
    const categoryKey = categoryFromLedger(tx.category, "income", tx.description)
    const entry = byCategory.get(categoryKey) ?? { earned: 0, total: 0 }
    const txMonth = tx.date.slice(0, 7)
    if (txMonth === monthKey) entry.earned += tx.amount
    entry.total += tx.amount
    if (txMonth.length === 7) incomeMonths.add(txMonth)
    byCategory.set(categoryKey, entry)
  }

  const monthCount = Math.max(1, incomeMonths.size)
  return Array.from(byCategory.entries())
    .sort((a, b) => b[1].earned - a[1].earned || b[1].total - a[1].total)
    .map(([categoryKey, entry]) => {
      const meta = categoryMeta(categoryKey)
      return {
        id: `inc-${categoryKey.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        name: categoryKey,
        categoryKey,
        value: Math.round(entry.earned * 100) / 100,
        monthlyAvg: Math.round((entry.total / monthCount) * 100) / 100,
        color: meta.color,
        badge: meta.badge,
      }
    })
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
    flow: TxFlow
    status?: TxStatusFilter
    paymentMethod?: string
    search: string
    category: string
    dateStart: string
    dateEnd: string
  }
): Transaction[] {
  const search = opts.search.trim().toLowerCase()
  const targetMethod = opts.paymentMethod && opts.paymentMethod !== "All" ? canonicalPaymentMethod(opts.paymentMethod) : ""
  return transactions.filter((tx) => {
    if (opts.dateStart) {
      const endBound = opts.dateEnd || opts.dateStart
      if (tx.date < opts.dateStart || tx.date > endBound) return false
    }
    if (opts.flow === "Expense" && tx.amount >= 0) return false
    if (opts.flow === "Income" && tx.amount <= 0) return false
    const txStatus = String(tx.status ?? "").trim().toLowerCase()
    if (opts.status === "Pending" && txStatus !== "pending") return false
    if (opts.status === "Paid" && txStatus !== "paid") return false
    if (targetMethod && canonicalPaymentMethod(tx.source) !== targetMethod) return false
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

export type TransactionSuggestion = {
  description: string
  latestDate: string
  count: number
  category: string
  source: string
  latestTx: Transaction
}

type FrequencyStat = {
  count: number
  latestDate: string
  latestCreatedAt: string
}

function recordFrequency(
  map: Map<string, FrequencyStat>,
  value: string,
  date: string,
  createdAt: string
) {
  if (!value) return
  const existing = map.get(value)
  if (existing) {
    existing.count += 1
    if (
      date > existing.latestDate ||
      (date === existing.latestDate && createdAt.localeCompare(existing.latestCreatedAt) > 0)
    ) {
      existing.latestDate = date
      existing.latestCreatedAt = createdAt
    }
    return
  }
  map.set(value, { count: 1, latestDate: date, latestCreatedAt: createdAt })
}

function pickMostCommon(map: Map<string, FrequencyStat>, fallback: string): string {
  let bestKey = fallback
  let best: FrequencyStat | null = null
  for (const [key, stat] of map) {
    if (
      !best ||
      stat.count > best.count ||
      (stat.count === best.count &&
        (stat.latestDate > best.latestDate ||
          (stat.latestDate === best.latestDate &&
            stat.latestCreatedAt.localeCompare(best.latestCreatedAt) > 0)))
    ) {
      bestKey = key
      best = stat
    }
  }
  return bestKey
}

/** Finds unique historical descriptions with match counts and most common category/payment for a typed query. */
export function suggestTransactionsByDescription(
  transactions: Transaction[],
  query: string,
  limit = 6
): TransactionSuggestion[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  const grouped = new Map<
    string,
    TransactionSuggestion & {
      categoryCounts: Map<string, FrequencyStat>
      sourceCounts: Map<string, FrequencyStat>
    }
  >()
  for (const tx of transactions) {
    const desc = String(tx.description ?? "").trim()
    if (!desc) continue
    const key = desc.toLowerCase()
    if (!key.includes(needle)) continue
    const createdAt = String(tx.createdAt ?? "")
    const category = String(tx.category ?? "").trim() ? canonicalCategory(tx.category) : ""
    const source = String(tx.source ?? "").trim() ? canonicalPaymentMethod(tx.source) : ""
    const existing = grouped.get(key)
    if (existing) {
      existing.count += 1
      recordFrequency(existing.categoryCounts, category, tx.date, createdAt)
      recordFrequency(existing.sourceCounts, source, tx.date, createdAt)
      const newerDate = tx.date > existing.latestDate
      const sameDateNewerTs =
        tx.date === existing.latestDate &&
        createdAt.localeCompare(String(existing.latestTx.createdAt ?? "")) > 0
      if (newerDate || sameDateNewerTs) {
        existing.latestDate = tx.date
        existing.description = desc
        existing.latestTx = tx
      }
      continue
    }
    const categoryCounts = new Map<string, FrequencyStat>()
    const sourceCounts = new Map<string, FrequencyStat>()
    recordFrequency(categoryCounts, category, tx.date, createdAt)
    recordFrequency(sourceCounts, source, tx.date, createdAt)
    grouped.set(key, {
      description: desc,
      latestDate: tx.date,
      count: 1,
      category,
      source,
      latestTx: tx,
      categoryCounts,
      sourceCounts,
    })
  }
  return [...grouped.values()]
    .map(({ categoryCounts, sourceCounts, ...entry }) => ({
      ...entry,
      category: pickMostCommon(categoryCounts, entry.category),
      source: pickMostCommon(sourceCounts, entry.source),
    }))
    .sort((a, b) => {
      const aPrefix = a.description.toLowerCase().startsWith(needle) ? 0 : 1
      const bPrefix = b.description.toLowerCase().startsWith(needle) ? 0 : 1
      if (aPrefix !== bPrefix) return aPrefix - bPrefix
      if (a.count !== b.count) return b.count - a.count
      return (
        b.latestDate.localeCompare(a.latestDate) ||
        String(b.latestTx.createdAt ?? "").localeCompare(String(a.latestTx.createdAt ?? "")) ||
        a.description.localeCompare(b.description)
      )
    })
    .slice(0, limit)
}

/**
 * Derives transaction status from flow and payment method:
 * - Income is always `"Settled"`.
 * - Non-credit-card expenses are always `"Paid"`.
 * - Credit-card expenses are always `"Pending"`, except when editing a credit-card
 *   expense that was already settled (`"Paid"`) via Pay Due and stays on a credit card.
 */
export function resolveTransactionStatus(input: {
  flow: "expense" | "income"
  source: string
  creditCards?: readonly { name: string }[]
  previous?: { status: string; source: string; amount: number } | null
}): "Paid" | "Pending" | "Settled" {
  if (input.flow === "income") return "Settled"
  if (!isCreditCardPaymentMethod(input.source, input.creditCards)) return "Paid"
  if (
    input.previous &&
    input.previous.amount < 0 &&
    isCreditCardPaymentMethod(input.previous.source, input.creditCards) &&
    String(input.previous.status ?? "").trim().toLowerCase() === "paid"
  ) {
    return "Paid"
  }
  return "Pending"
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
