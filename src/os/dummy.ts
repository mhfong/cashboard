import type {
  Bill,
  BudgetPlan,
  CashAccount,
  CreditCard,
  ExpenseCategory,
  IbPortfolio,
  InvestmentAccount,
  MonthlyPoint,
  MonthHistory,
  Transaction,
} from "@/os/types.ts"

export const TODAY_ISO = "2026-11-23"
export const DEFAULT_DISPLAY_NAME = "Owen Pang"

export const CASH_ACCOUNTS: CashAccount[] = [
  { id: "pool-saving", poolKey: "saving", name: "Saving Account", balance: 65000 },
  { id: "pool-octopus", poolKey: "octopus", name: "Octopus", balance: 400 },
  { id: "pool-payme", poolKey: "payme", name: "PayMe", balance: 1500 },
  { id: "pool-cash", poolKey: "cash", name: "Real Cash", balance: 1500 },
]

export const INVESTMENT_ACCOUNTS: InvestmentAccount[] = [
  { id: "inv-etf", name: "Global & HSI ETFs", balance: 312000 },
  { id: "inv-mmf", name: "HKD Money Market", balance: 112000 },
]

export const CREDIT_CARDS: CreditCard[] = [
  {
    id: "cc-hsbc-red",
    name: "HSBC Red",
    creditLimit: 120000,
    statementBalance: 12580,
    postStatementSpent: 2270,
    unpaidBalance: 14850,
    statementDate: "2026-11-20",
    dueDate: "2026-11-26",
    maxBorrowCredit: 18000,
    paidThisCycle: false,
    borrowScheduled: false,
    borrowedThisCycle: false,
  },
  {
    id: "cc-sc-mc",
    name: "SC Mastercard",
    creditLimit: 80000,
    statementBalance: 5500,
    postStatementSpent: 2300,
    unpaidBalance: 7800,
    statementDate: "2026-11-22",
    dueDate: "2026-11-30",
    maxBorrowCredit: 10000,
    paidThisCycle: false,
    borrowScheduled: false,
    borrowedThisCycle: false,
  },
  {
    id: "cc-mox",
    name: "Mox",
    creditLimit: 60000,
    statementBalance: 2100,
    postStatementSpent: 2100,
    unpaidBalance: 4200,
    statementDate: "2026-11-18",
    dueDate: "2026-12-03",
    maxBorrowCredit: 12000,
    paidThisCycle: false,
    borrowScheduled: false,
    borrowedThisCycle: false,
  },
  {
    id: "cc-dbs-eminent",
    name: "DBS Eminent",
    creditLimit: 100000,
    statementBalance: 5151,
    postStatementSpent: 1299,
    unpaidBalance: 6450,
    statementDate: "2026-11-24",
    dueDate: "2026-12-06",
    maxBorrowCredit: 15000,
    paidThisCycle: false,
    borrowScheduled: false,
    borrowedThisCycle: false,
  },
]

export const BILLS: Bill[] = []

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  { id: "cat-food", name: "Food", categoryKey: "Food", spent: 7140, baseSpent: 7140, monthlyAvg: 6000 },
  { id: "cat-cards", name: "Card Collecting", categoryKey: "Card Collecting", spent: 2300, baseSpent: 2300, monthlyAvg: 2000 },
  { id: "cat-travel", name: "Travel", categoryKey: "Travel", spent: 5880, baseSpent: 5880, monthlyAvg: 2000 },
  { id: "cat-transport", name: "Transport", categoryKey: "Transport", spent: 1840, baseSpent: 1840, monthlyAvg: 2000 },
  { id: "cat-entertainment", name: "Entertainment", categoryKey: "Entertainment", spent: 1650, baseSpent: 1650, monthlyAvg: 2500 },
  { id: "cat-bills", name: "Bills", categoryKey: "Bills", spent: 1230, baseSpent: 1230, monthlyAvg: 3000 },
  { id: "cat-gambling", name: "Gambling", categoryKey: "Gambling", spent: 0, baseSpent: 0, monthlyAvg: 1000 },
  { id: "cat-tax", name: "Tax", categoryKey: "Tax", spent: 0, baseSpent: 0, monthlyAvg: 1500 },
  { id: "cat-home", name: "Home", categoryKey: "Home", spent: 14500, baseSpent: 14500, monthlyAvg: 17500 },
  { id: "cat-other", name: "Others", categoryKey: "Others", spent: 900, baseSpent: 900, monthlyAvg: 3000 },
  { id: "cat-loan", name: "Loan", categoryKey: "Loan", spent: 0, baseSpent: 0, monthlyAvg: 0 },
]

export const DEFAULT_BUDGET_PLAN: BudgetPlan = {
  categories: {
    Food: { mode: "budget", goal: 5500, limit: 6500, fixedEstimate: null },
    "Card Collecting": { mode: "budget", goal: 2000, limit: 2500, fixedEstimate: null },
    Travel: { mode: "budget", goal: 2000, limit: 3500, fixedEstimate: null },
    Entertainment: { mode: "budget", goal: 2000, limit: 2800, fixedEstimate: null },
    Gambling: { mode: "budget", goal: 0, limit: 500, fixedEstimate: null },
    Others: { mode: "budget", goal: 1800, limit: 2500, fixedEstimate: null },
    Home: { mode: "fixed", goal: null, limit: null, fixedEstimate: 14500 },
    Bills: { mode: "fixed", goal: null, limit: null, fixedEstimate: 2500 },
    Transport: { mode: "fixed", goal: null, limit: null, fixedEstimate: 1850 },
    Tax: { mode: "fixed", goal: null, limit: null, fixedEstimate: 0 },
  },
  incomeMode: "auto",
  customMonthlyIncome: null,
  minMonthlySaving: 18550,
  horizonMonths: 6,
  basis: "savings",
}

export const CAT_MONTHLY_HISTORY: MonthHistory[] = [
  {
    key: "2026-06",
    label: "Jun 2026",
    spentById: { "cat-food": 5820, "cat-cards": 1450, "cat-travel": 2100, "cat-transport": 1760, "cat-entertainment": 2240, "cat-bills": 2860, "cat-gambling": 400, "cat-tax": 0, "cat-home": 14500, "cat-other": 2070 },
  },
  {
    key: "2026-07",
    label: "Jul 2026",
    spentById: { "cat-food": 6420, "cat-cards": 1850, "cat-travel": 3950, "cat-transport": 1920, "cat-entertainment": 2680, "cat-bills": 2940, "cat-gambling": 0, "cat-tax": 0, "cat-home": 14500, "cat-other": 1480 },
  },
  {
    key: "2026-08",
    label: "Aug 2026",
    spentById: { "cat-food": 5490, "cat-cards": 1200, "cat-travel": 1400, "cat-transport": 1810, "cat-entertainment": 1950, "cat-bills": 2790, "cat-gambling": 200, "cat-tax": 0, "cat-home": 14500, "cat-other": 1560 },
  },
  {
    key: "2026-09",
    label: "Sep 2026",
    spentById: { "cat-food": 5960, "cat-cards": 2150, "cat-travel": 980, "cat-transport": 1790, "cat-entertainment": 1820, "cat-bills": 2640, "cat-gambling": 0, "cat-tax": 0, "cat-home": 14500, "cat-other": 1360 },
  },
  {
    key: "2026-10",
    label: "Oct 2026",
    spentById: { "cat-food": 6380, "cat-cards": 1900, "cat-travel": 2450, "cat-transport": 1910, "cat-entertainment": 2120, "cat-bills": 2480, "cat-gambling": 0, "cat-tax": 1500, "cat-home": 14500, "cat-other": 1160 },
  },
  {
    key: "2026-11",
    label: "Nov 2026",
    spentById: { "cat-food": 7140, "cat-cards": 2300, "cat-travel": 5880, "cat-transport": 1840, "cat-entertainment": 1650, "cat-bills": 1230, "cat-gambling": 0, "cat-tax": 0, "cat-home": 14500, "cat-other": 900 },
  },
]

export const MONTHLY_SERIES: MonthlyPoint[] = [
  { label: "Jun25", income: 49500, expense: 32800 },
  { label: "Jul25", income: 50200, expense: 33400 },
  { label: "Aug25", income: 50800, expense: 31200 },
  { label: "Sep25", income: 51000, expense: 30900 },
  { label: "Oct25", income: 51600, expense: 32100 },
  { label: "Nov25", income: 52400, expense: 33600 },
  { label: "Dec25", income: 52000, expense: 35800 },
  { label: "Jan26", income: 54000, expense: 31400 },
  { label: "Feb26", income: 53500, expense: 29800 },
  { label: "Mar26", income: 55200, expense: 32100 },
  { label: "Apr26", income: 54800, expense: 30600 },
  { label: "May26", income: 56000, expense: 31900 },
  { label: "Jun26", income: 55600, expense: 33200 },
  { label: "Jul26", income: 57200, expense: 34100 },
  { label: "Aug26", income: 55900, expense: 30900 },
  { label: "Sep26", income: 54800, expense: 31200 },
  { label: "Oct26", income: 56400, expense: 32400 },
  { label: "Nov26", income: 58000, expense: 31200 },
]

export const TRANSACTIONS: Transaction[] = [
  { id: "tx-114", date: "2026-11-24", description: "K11 Musea Cinema & Concert Tickets", category: "Entertainment", status: "Paid", amount: -1650, source: "HSBC Red" },
  { id: "tx-113", date: "2026-11-24", description: "UNIQLO & Don Don Donki Shopping", category: "Entertainment", status: "Paid", amount: -620, source: "HSBC Red" },
  { id: "tx-112", date: "2026-11-24", description: "Apple Store Causeway Bay Accessory", category: "Others", status: "Paid", amount: -1299, source: "DBS Eminent" },
  { id: "tx-111", date: "2026-11-23", description: "Deliveroo & Specialty Coffee", category: "Food", status: "Paid", amount: -420, source: "MOX" },
  { id: "tx-110", date: "2026-11-23", description: "HKTVmall Household Restock", category: "Home", status: "Paid", amount: -1680, source: "MOX" },
  { id: "tx-109", date: "2026-11-22", description: "Cathay Pacific Flight Booking (HKG-NRT)", category: "Travel", status: "Pending", amount: -5880, source: "HSBC Red" },
  { id: "tx-108", date: "2026-11-21", description: "Pokemon TCG Booster Box (PSA Grading)", category: "Card Collecting", status: "Pending", amount: -2300, source: "SC Mastercard" },
  { id: "tx-107", date: "2026-11-20", description: "CitySuper & Omakase Dinner", category: "Food", status: "Paid", amount: -1480.5, source: "HSBC Red" },
  { id: "tx-106", date: "2026-11-19", description: "MTR Monthly Pass & Airport Express", category: "Transport", status: "Paid", amount: -840, source: "DBS Eminent" },
  { id: "tx-104", date: "2026-11-16", description: "IBKR Deposit", category: "IBKR Deposit", status: "Settled", amount: -16240, source: "FPS" },
  { id: "tx-103", date: "2026-11-15", description: "Monthly Salary Direct Credit", category: "Salary", status: "Settled", amount: 58000, source: "FPS" },
  { id: "tx-102", date: "2026-11-10", description: "Kowloon Residence Monthly Rent", category: "Home", status: "Paid", amount: -14500, source: "FPS" },
  { id: "tx-101", date: "2026-11-05", description: "Mox High-Yield Savings Interest", category: "Others", status: "Settled", amount: 1120.4, source: "MOX" },
  { id: "tx-100", date: "2026-10-18", description: "Autumn Japan JR Pass & Hotel Deposit", category: "Travel", status: "Paid", amount: -3420, source: "HSBC Red" },
  { id: "tx-099", date: "2026-10-15", description: "October Salary Direct Credit", category: "Salary", status: "Settled", amount: 56400, source: "FPS" },
]

export const DEFAULT_KPI_ORDER = [
  "net-balance",
  "cash-flow",
  "monthly-loan",
  "investment-balance",
  "monthly-saving",
  "monthly-expense",
] as const

export const EMPTY_IB_PORTFOLIO: IbPortfolio = {
  nlv: 0,
  deposit: 0,
  totalPnl: 0,
  winRate: 0,
  perfRanges: {
    "1M": { label: "1M performance", points: [{ date: "—", ret: 0, pnl: 0, nlv: 0 }] },
    "3M": { label: "3M performance", points: [{ date: "—", ret: 0, pnl: 0, nlv: 0 }] },
    YTD: { label: "YTD performance", points: [{ date: "—", ret: 0, pnl: 0, nlv: 0 }] },
    "1Y": { label: "1Y performance", points: [{ date: "—", ret: 0, pnl: 0, nlv: 0 }] },
  },
  positions: [],
  tradesByDate: {},
}

export const IB_PORTFOLIO: IbPortfolio = {
  nlv: 424000,
  deposit: 320000,
  totalPnl: 104000,
  winRate: 78.3,
  perfRanges: {
    "1M": {
      label: "1M performance",
      points: [
        { date: "Oct 27", ret: 0.0, pnl: 0, nlv: 407360 },
        { date: "Nov 03", ret: -1.1, pnl: -4480, nlv: 402880 },
        { date: "Nov 10", ret: 1.4, pnl: 5700, nlv: 413060 },
        { date: "Nov 17", ret: 2.8, pnl: 11400, nlv: 418760 },
        { date: "Nov 25", ret: 4.08, pnl: 16640, nlv: 424000 },
      ],
    },
    "3M": {
      label: "3M performance",
      points: [
        { date: "Aug 26", ret: 0.0, pnl: 0, nlv: 378500 },
        { date: "Sep 15", ret: 3.1, pnl: 11730, nlv: 390230 },
        { date: "Oct 05", ret: 6.4, pnl: 24220, nlv: 402720 },
        { date: "Oct 28", ret: 8.9, pnl: 33680, nlv: 412180 },
        { date: "Nov 25", ret: 12.02, pnl: 45500, nlv: 424000 },
      ],
    },
    YTD: {
      label: "YTD performance",
      points: [
        { date: "Jan26", ret: 0.0, pnl: 0, nlv: 342000 },
        { date: "Feb26", ret: -2.4, pnl: -8200, nlv: 333800 },
        { date: "Mar26", ret: 5.1, pnl: 17440, nlv: 359440 },
        { date: "Apr26", ret: -1.6, pnl: -5470, nlv: 336530 },
        { date: "May26", ret: 7.4, pnl: 25300, nlv: 367300 },
        { date: "Jun26", ret: 9.8, pnl: 33500, nlv: 375500 },
        { date: "Jul26", ret: 12.5, pnl: 42750, nlv: 384750 },
        { date: "Aug26", ret: 11.9, pnl: 40700, nlv: 382700 },
        { date: "Sep26", ret: 15.2, pnl: 51980, nlv: 393980 },
        { date: "Oct26", ret: 19.1, pnl: 65320, nlv: 407320 },
        { date: "Nov26", ret: 23.98, pnl: 82000, nlv: 424000 },
      ],
    },
    "1Y": {
      label: "1Y performance",
      points: [
        { date: "Dec25", ret: 0.0, pnl: 0, nlv: 320000 },
        { date: "Feb26", ret: 4.3, pnl: 13800, nlv: 333800 },
        { date: "Apr26", ret: 5.2, pnl: 16530, nlv: 336530 },
        { date: "Jun26", ret: 17.3, pnl: 55500, nlv: 375500 },
        { date: "Aug26", ret: 19.6, pnl: 62700, nlv: 382700 },
        { date: "Oct26", ret: 27.3, pnl: 87320, nlv: 407320 },
        { date: "Nov26", ret: 32.5, pnl: 104000, nlv: 424000 },
      ],
    },
  },
  positions: [
    { symbol: "VOO", name: "Vanguard S&P 500 ETF", market: "ETF", ccy: "USD", qty: 30, avgPrice: 468.2, lastPrice: 548.6, marketValueHKD: 128372, dailyPnlHKD: 1420, unrealizedPnlHKD: 18814 },
    { symbol: "NVDA", name: "NVIDIA Corp.", market: "US", ccy: "USD", qty: 85, avgPrice: 108.5, lastPrice: 142.8, marketValueHKD: 94676, dailyPnlHKD: 2180, unrealizedPnlHKD: 22741 },
    { symbol: "2800.HK", name: "Tracker Fund of Hong Kong", market: "ETF", ccy: "HKD", qty: 3800, avgPrice: 19.85, lastPrice: 22.6, marketValueHKD: 85880, dailyPnlHKD: -640, unrealizedPnlHKD: 10450 },
    { symbol: "0700.HK", name: "Tencent Holdings Ltd.", market: "HK", ccy: "HKD", qty: 120, avgPrice: 368, lastPrice: 432.4, marketValueHKD: 51888, dailyPnlHKD: 890, unrealizedPnlHKD: 7728 },
    { symbol: "AAPL", name: "Apple Inc.", market: "US", ccy: "USD", qty: 22, avgPrice: 204, lastPrice: 231.5, marketValueHKD: 39725, dailyPnlHKD: 310, unrealizedPnlHKD: 4719 },
    { symbol: "9988.HK", name: "Alibaba Group Holding", market: "HK", ccy: "HKD", qty: 250, avgPrice: 98.4, lastPrice: 93.8, marketValueHKD: 23450, dailyPnlHKD: -420, unrealizedPnlHKD: -1150 },
  ],
  tradesByDate: {
    "2026-11-03": [{ symbol: "NVDA", side: "SELL", qty: 15, price: "US$ 138.40", pnl: 3420, time: "22:45 HKT" }],
    "2026-11-06": [{ symbol: "9988.HK", side: "SELL", qty: 100, price: "HK$ 91.20", pnl: -1280, time: "14:15 HKT" }],
    "2026-11-11": [{ symbol: "0700.HK", side: "SELL", qty: 40, price: "HK$ 429.00", pnl: 2860, time: "11:20 HKT" }],
    "2026-11-16": [{ symbol: "2800.HK", side: "BUY", qty: 500, price: "HK$ 22.10", pnl: 0, time: "10:05 HKT" }],
    "2026-11-19": [{ symbol: "AAPL", side: "SELL", qty: 10, price: "US$ 230.80", pnl: 2140, time: "23:10 HKT" }],
    "2026-11-24": [{ symbol: "NVDA", side: "SELL", qty: 20, price: "US$ 143.10", pnl: 6120, time: "22:52 HKT" }],
    "2026-11-25": [{ symbol: "VOO", side: "SELL", qty: 5, price: "US$ 548.60", pnl: 3380, time: "22:40 HKT" }],
    "2026-10-14": [{ symbol: "0700.HK", side: "SELL", qty: 50, price: "HK$ 418.00", pnl: 4100, time: "15:10 HKT" }],
    "2026-10-22": [{ symbol: "NVDA", side: "SELL", qty: 10, price: "US$ 131.50", pnl: -950, time: "22:35 HKT" }],
  },
}

export const CATEGORY_META: Record<string, { color: string; badge: string; icon: string }> = {
  Home: { color: "var(--accent-orange)", badge: "badge-orange", icon: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9 20v-6h6v6"/>' },
  Food: { color: "var(--accent-red)", badge: "badge-red", icon: '<path d="M6 3v7a3 3 0 0 0 6 0V3"/><path d="M9 3v18"/><path d="M18 3v18"/><path d="M18 3a3 3 0 0 0-3 3v5h3"/>' },
  Travel: { color: "var(--accent-blue)", badge: "badge-blue", icon: '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>' },
  "Card Collecting": { color: "var(--accent-purple)", badge: "badge-purple", icon: '<path d="M12.65 7.65a2 2 0 0 1 2.629-1.046l5.51 2.374a2 2 0 0 1 1.046 2.628l-3.957 9.184a2 2 0 0 1-2.628 1.046l-5.51-2.374a2 2 0 0 1-1.046-2.628z"/><path d="M18 7.777V4a2 2 0 0 0-2-2h-6a2 2 0 0 0-2 2v10a2 2 0 0 0 1.137 1.805"/><path d="m8 4.389-4.364.809a2 2 0 0 0-1.602 2.33l1.822 9.833a2 2 0 0 0 2.331 1.602l2.542-.47"/>' },
  Transport: { color: "var(--accent-cyan)", badge: "badge-cyan", icon: '<rect x="4" y="4" width="16" height="12" rx="3"/><path d="M4 11h16"/><circle cx="8" cy="19" r="1.5"/><circle cx="16" cy="19" r="1.5"/>' },
  Entertainment: { color: "var(--accent-pink)", badge: "badge-pink", icon: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>' },
  Bills: { color: "var(--accent-amber)", badge: "badge-amber", icon: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M14 8H8"/><path d="M16 12H8"/><path d="M13 16H8"/>' },
  Gambling: { color: "var(--accent-amber-red)", badge: "badge-amber-red", icon: '<rect width="12" height="12" x="2" y="10" rx="2" ry="2"/><path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"/><path d="M6 18h.01"/><path d="M10 14h.01"/><path d="M15 6h.01"/><path d="M18 9h.01"/>' },
  Tax: { color: "var(--accent-indigo)", badge: "badge-indigo", icon: '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>' },
  Others: { color: "var(--accent-slate)", badge: "badge-slate", icon: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>' },
  Other: { color: "var(--accent-slate)", badge: "badge-slate", icon: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>' },
  Salary: { color: "var(--accent-green)", badge: "badge-green", icon: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>' },
  Investment: { color: "var(--accent-emerald)", badge: "badge-emerald", icon: '<path d="M12 16v5"/><path d="M16 14v7"/><path d="M20 10v11"/><path d="m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15"/><path d="M4 18v3"/><path d="M8 14v7"/>' },
  Income: { color: "var(--accent-green)", badge: "badge-green", icon: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>' },
  Investments: { color: "var(--accent-emerald)", badge: "badge-emerald", icon: '<path d="M3 3v18h18"/><path d="M7 14l4-4 3 3 5-6"/>' },
  "Credit Payment": { color: "var(--accent-amber)", badge: "badge-amber", icon: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>' },
  "Borrow Draw": { color: "var(--accent-gold)", badge: "badge-gold", icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 10h6"/>' },
  "IBKR Deposit": { color: "var(--accent-emerald)", badge: "badge-emerald", icon: '<path d="M12 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5"/><path d="M18 12h.01"/><path d="M19 22v-6"/><path d="m22 19-3-3-3 3"/><path d="M6 12h.01"/><circle cx="12" cy="12" r="2"/>' },
  "IBKR Withdrawal": { color: "var(--accent-green)", badge: "badge-green", icon: '<path d="M12 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5"/><path d="m16 19 3 3 3-3"/><path d="M18 12h.01"/><path d="M19 16v6"/><path d="M6 12h.01"/><circle cx="12" cy="12" r="2"/>' },
  Loan: { color: "var(--accent-gold)", badge: "badge-gold", icon: '<path d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17"/><path d="m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9"/><path d="m2 16 6 6"/><circle cx="16" cy="9" r="2.9"/><circle cx="6" cy="5" r="3"/>' },
}
