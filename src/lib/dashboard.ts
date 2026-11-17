export type MonthFlow = {
  id: string
  label: string
  income: number
  expense: number
}

export type CategoryShare = {
  category: string
  share: number
}

export type DatedEvent = {
  id: string
  date: string
  title: string
  detail: string
  kind: "statement" | "due"
  note?: string
}

export type CashFlowStatus = "At Risk" | "Healthy"

export type TimelineEvent = DatedEvent & {
  dateLabel: string
}

export type DashboardInput = {
  asOf: string
  balance: { amount: number; prior: number }
  cash: { amount: number; prior: number }
  unpaidCards: readonly { amount: number }[]
  priorLoan: number
  months: readonly MonthFlow[]
  categoryShares: readonly CategoryShare[]
  bills: readonly { id: string; name: string; dueOn: string }[]
  cardEvents: readonly DatedEvent[]
}

export type DashboardSummary = {
  balance: { amount: number; change: number }
  cash: { amount: number; change: number }
  loan: { amount: number; change: number }
  cashFlow: CashFlowStatus
  cashFlowMonth: string
  averageExpense: { amount: number; change: number }
  averageSaving: { amount: number; change: number }
  months: MonthFlow[]
  categories: { category: string; amount: number }[]
  past: TimelineEvent[]
  upcoming: TimelineEvent[]
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

export function cashFlowStatus(
  income: number,
  expense: number
): CashFlowStatus {
  return expense > income ? "At Risk" : "Healthy"
}

export function percentChange(current: number, prior: number): number {
  if (prior === 0) return 0
  return ((current - prior) / Math.abs(prior)) * 100
}

export function formatSignedPercent(value: number): string {
  const rounded = Math.round(Math.abs(value) * 10) / 10
  const text = rounded.toFixed(1)
  if (value > 0) return `+${text}%`
  if (value < 0) return `−${text}%`
  return `${text}%`
}

export function shiftIsoDate(iso: string, months: number): string {
  const [year, month, day] = iso.split("-").map(Number)
  const shifted = new Date(
    Date.UTC(year ?? 1970, (month ?? 1) - 1 + months, day ?? 1)
  )
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0")
  const d = String(shifted.getUTCDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function formatDayMonth(iso: string): string {
  const [, month, day] = iso.split("-").map(Number)
  return `${day} ${MONTHS[(month ?? 1) - 1]}`
}

function average(values: readonly number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

export function periodAverages(months: readonly MonthFlow[], window = 3) {
  const current = months.slice(-window)
  const previous = months.slice(-window * 2, -window)
  const income = average(current.map((month) => month.income))
  const expense = average(current.map((month) => month.expense))
  const saving = average(current.map((month) => month.income - month.expense))
  const previousIncome = average(previous.map((month) => month.income))
  const previousExpense = average(previous.map((month) => month.expense))
  const previousSaving = average(
    previous.map((month) => month.income - month.expense)
  )
  return {
    income,
    expense,
    saving,
    incomeChange: percentChange(income, previousIncome),
    expenseChange: percentChange(expense, previousExpense),
    savingChange: percentChange(saving, previousSaving),
  }
}

export function categoryAmounts(
  expenseAverage: number,
  shares: readonly CategoryShare[]
): { category: string; amount: number }[] {
  const roundedAverage = Math.round(expenseAverage)
  const amounts = shares.map((share) => ({
    category: share.category,
    amount: Math.round(roundedAverage * share.share),
  }))
  const drift =
    roundedAverage - amounts.reduce((sum, item) => sum + item.amount, 0)
  const first = amounts[0]
  if (first) first.amount += drift
  return amounts
}

function withLabel(event: DatedEvent): TimelineEvent {
  return { ...event, dateLabel: formatDayMonth(event.date) }
}

export function splitTimeline(
  events: readonly DatedEvent[],
  asOf: string
): { past: TimelineEvent[]; upcoming: TimelineEvent[] } {
  const pastStart = shiftIsoDate(asOf, -1)
  const past = events
    .filter((event) => event.date >= pastStart && event.date < asOf)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(withLabel)
  const upcoming = events
    .filter((event) => event.date >= asOf)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(withLabel)
  return { past, upcoming }
}

export function buildDashboardSummary(input: DashboardInput): DashboardSummary {
  const loan = input.unpaidCards.reduce((sum, bill) => sum + bill.amount, 0)
  const latest = input.months[input.months.length - 1]
  const averages = periodAverages(input.months)
  const billEvents: DatedEvent[] = input.bills.map((bill) => ({
    id: `bill-${bill.id}`,
    date: bill.dueOn,
    title: "Bill due",
    detail: bill.name,
    kind: "due",
  }))
  const timeline = splitTimeline(
    [...input.cardEvents, ...billEvents],
    input.asOf
  )

  return {
    balance: {
      amount: input.balance.amount,
      change: percentChange(input.balance.amount, input.balance.prior),
    },
    cash: {
      amount: input.cash.amount,
      change: percentChange(input.cash.amount, input.cash.prior),
    },
    loan: {
      amount: loan,
      change: percentChange(loan, input.priorLoan),
    },
    cashFlow: cashFlowStatus(latest?.income ?? 0, latest?.expense ?? 0),
    cashFlowMonth: latest?.label ?? "",
    averageExpense: {
      amount: Math.round(averages.expense),
      change: averages.expenseChange,
    },
    averageSaving: {
      amount: Math.round(averages.saving),
      change: averages.savingChange,
    },
    months: [...input.months],
    categories: categoryAmounts(averages.expense, input.categoryShares),
    past: timeline.past,
    upcoming: timeline.upcoming,
  }
}
