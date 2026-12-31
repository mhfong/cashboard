export type LoginMode = "dev" | "prod"
export type ComboRange = "12M" | "YTD" | "ALL"
export type PieView = "expense" | "income"
export type PieShape = "donut" | "treemap"
export type TxRange = "MTD" | "YTD" | "ALL"
export type TxFlow = "All" | "Expense" | "Income"
export type TxStatusFilter = "All" | "Pending" | "Paid"
export type IbPerfRange = "1M" | "3M" | "YTD" | "1Y"
export type IbMarket = "All" | "US" | "HK" | "ETF"
export type BillStatus = "Due Soon" | "Scheduled" | "Paid"

export type CashPoolKey = "saving" | "octopus" | "payme" | "cash"
export type CashAccount = {
  id: string
  name: string
  balance: number
  poolKey?: CashPoolKey
}
export type OctopusPoolConfig = {
  linkedCardId: string | null
  autoAddAmount: number
}
export type InvestmentAccount = { id: string; name: string; balance: number }

export type LedgerAccount = {
  id: string
  kind: string
  slug: string
  institution: string
  productName: string
  displayName: string
  currency: string
  isActive: boolean
  bookBalance: number | null
}

export type CreditCard = {
  id: string
  accountId?: string
  name: string
  creditLimit: number
  statementBalance: number
  postStatementSpent: number
  unpaidBalance: number
  statementDate: string
  dueDate: string
  statementDay?: number
  dueDay?: number
  maxBorrowCredit: number
  paidThisCycle: boolean
  lastPaidDate?: string
  lastPaidAmount?: number
  borrowScheduled: boolean
  borrowedThisCycle: boolean
  /** Numeric `borrowed_this_cycle` from the ledger, when the row has one. */
  borrowedAmount?: number | null
  currency?: string
  isActive?: boolean
}

export type RegularExpenseCategory = "Home" | "Bills"

export type RegularExpense = {
  id: string
  description: string
  category: RegularExpenseCategory
  dayOfMonth: number
  amount: number
  source: string
}

export type Bill = {
  id: string
  name: string
  dueDate: string
  amount: number
  status: BillStatus
  category: string
}

export type ExpenseCategory = {
  id: string
  name: string
  categoryKey: string
  spent: number
  baseSpent: number
  monthlyAvg: number
}

export type MonthHistory = {
  key: string
  label: string
  spentById: Record<string, number>
}

export type MonthlyPoint = { label: string; income: number; expense: number }

export type Transaction = {
  id: string
  date: string
  description: string
  category: string
  status: string
  amount: number
  source: string
  createdAt?: string
  excludeFromChart?: boolean
  accountId?: string | null
  accountKind?: string | null
  externalId?: string | null
  originalDescription?: string
  currency?: string
  matchGroupId?: string | null
}

export type TimelineAction = {
  title: string
  dueDate: string
  amount: number
  lane: string
}

export type HealthResult = {
  isAtRisk: boolean
  isCritical: boolean
  statusLabel: string
  unpaidCards: CreditCard[]
  nextCard: CreditCard | null
  dueAmt: number
  totalUnpaidDue: number
  totalCash: number
  expectedIncome: number
  availableBorrow: number
  effectiveCash: number
  daysToDue: number | null
  isUrgentDue: boolean
  enoughTotal: boolean
  enoughWithBorrow: boolean
  enoughForAllDue: boolean
  shortfall: number
  shortfallWithBorrow: number
  reasons: string[]
  nextAction: TimelineAction
}

export type KpiId =
  | "net-balance"
  | "cash-flow"
  | "monthly-loan"
  | "investment-balance"
  | "monthly-saving"
  | "monthly-expense"

export type KpiValues = {
  netBalance: number
  cashFlow: number
  monthlyLoan: number
  totalDebt: number
  totalLoan: number
  investmentBalance: number
  monthlySaving: number
  monthlyExpense: number
  totalCash: number
}

export type IbPoint = { date: string; ret: number; pnl: number; nlv: number }

export type IbPosition = {
  symbol: string
  name: string
  market: string
  ccy: string
  qty: number
  avgPrice: number
  lastPrice: number
  marketValueHKD: number
  dailyPnlHKD: number
  unrealizedPnlHKD: number
}

export type IbTrade = {
  symbol: string
  side: "BUY" | "SELL"
  qty: number
  price: string
  pnl: number
  time: string
}

export type IbPortfolio = {
  nlv: number
  deposit: number
  totalPnl: number
  winRate: number
  perfRanges: Record<IbPerfRange, { label: string; points: IbPoint[] }>
  positions: IbPosition[]
  tradesByDate: Record<string, IbTrade[]>
}

export type CatDrillItem = {
  id: string
  name: string
  categoryKey: string
  badge?: string
}

export type Toast = {
  id: number
  title: string
  message: string
  badge: string
  onUndo?: () => void
}

export type TxDraft = {
  id: string | null
  flow: "expense" | "income"
  date: string
  amount: string
  description: string
  category: string
  status: string
  source: string
  pendingKey?: string
  pendingCreatedAt?: string
}

export type CardDraft = {
  id: string | null
  name: string
  creditLimit: string
  maxBorrowCredit: string
  statementBalance: string
  postStatementSpent: string
  statementDay: string
  dueDay: string
}

export type CategoryBudgetMode = "budget" | "fixed"

export type CategoryBudget = {
  mode: CategoryBudgetMode
  goal: number | null
  limit: number | null
  fixedEstimate: number | null
  rolloverMonths?: number
}

export type IncomeAssumptionMode = "auto" | "custom"
export type ProjectionHorizon = 3 | 6 | 12
export type ProjectionBasis = "savings" | "cash"

export type BudgetPlan = {
  categories: Record<string, CategoryBudget>
  incomeMode: IncomeAssumptionMode
  customMonthlyIncome: number | null
  minMonthlySaving: number | null
  horizonMonths: ProjectionHorizon
  basis: ProjectionBasis
}

