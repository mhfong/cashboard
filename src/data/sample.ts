import type { CategoryShare, DatedEvent, MonthFlow } from "@/lib/dashboard.ts"
import type { Transaction } from "@/lib/money.ts"

export const CATEGORIES = [
  "Utilities",
  "Groceries",
  "Food & Dining",
  "Transport",
  "Income",
  "Rent",
  "Healthcare",
  "Shopping",
] as const

export const SEED_TRANSACTIONS: Transaction[] = [
  {
    id: "txn-grocery",
    description: "Grocery Store",
    category: "Groceries",
    date: "13 Oct",
    amount: -1280,
  },
  {
    id: "txn-salary",
    description: "Salary Deposit",
    category: "Income",
    date: "15 Oct",
    amount: 48000,
  },
  {
    id: "txn-dining",
    description: "Food & Dining",
    category: "Food & Dining",
    date: "15 Oct",
    amount: -860,
  },
  {
    id: "txn-dividend",
    description: "Dividend",
    category: "Income",
    date: "10 Oct",
    amount: 3450,
  },
  {
    id: "txn-transit",
    description: "Transit",
    category: "Transport",
    date: "15 Oct",
    amount: -150,
  },
]

export const SAMPLE_AS_OF = "2026-11-09"

export const TOTAL_BALANCE = { amount: 1_450_200, prior: 1_416_211 }
export const TOTAL_CASH = { amount: 186_400, prior: 184_921 }

export const UNPAID_CARD_BILLS = [
  { id: "card-4242", name: "Sample card ···· 4242", amount: 6480 },
  { id: "card-1881", name: "Sample card ···· 1881", amount: 2120 },
  { id: "card-3301", name: "Sample card ···· 3301", amount: 980 },
]

export const PRIOR_CARD_LOAN = 9716

export const MONTHLY_FLOW: MonthFlow[] = [
  { id: "2026-06", label: "Jun", income: 52000, expense: 28400 },
  { id: "2026-07", label: "Jul", income: 51500, expense: 31200 },
  { id: "2026-08", label: "Aug", income: 53000, expense: 29800 },
  { id: "2026-09", label: "Sep", income: 50800, expense: 34100 },
  { id: "2026-10", label: "Oct", income: 51450, expense: 27600 },
  { id: "2026-11", label: "Nov", income: 42000, expense: 46800 },
]

export const EXPENSE_CATEGORY_SHARES: CategoryShare[] = [
  { category: "Rent", share: 0.46 },
  { category: "Groceries", share: 0.16 },
  { category: "Food & Dining", share: 0.14 },
  { category: "Transport", share: 0.08 },
  { category: "Utilities", share: 0.06 },
  { category: "Shopping", share: 0.1 },
]

export const CARD_TIMELINE: DatedEvent[] = [
  {
    id: "stmt-3301-oct",
    date: "2026-10-12",
    title: "Statement closed",
    detail: "Sample card ···· 3301",
    kind: "statement",
  },
  {
    id: "stmt-4242-oct",
    date: "2026-10-15",
    title: "Statement closed",
    detail: "Sample card ···· 4242",
    kind: "statement",
  },
  {
    id: "stmt-1881-oct",
    date: "2026-10-20",
    title: "Statement closed",
    detail: "Sample card ···· 1881",
    kind: "statement",
  },
  {
    id: "due-4242-oct",
    date: "2026-10-25",
    title: "Card payment due",
    detail: "Sample card ···· 4242",
    kind: "due",
    note: "Sample cycle already in the past month.",
  },
  {
    id: "due-1881-oct",
    date: "2026-10-28",
    title: "Card payment due",
    detail: "Sample card ···· 1881",
    kind: "due",
    note: "Sample cycle already in the past month.",
  },
  {
    id: "due-3301-nov",
    date: "2026-11-02",
    title: "Card payment due",
    detail: "Sample card ···· 3301",
    kind: "due",
    note: "Sample cycle already in the past month.",
  },
  {
    id: "stmt-3301-nov",
    date: "2026-11-12",
    title: "Statement date",
    detail: "Sample card ···· 3301",
    kind: "statement",
  },
  {
    id: "stmt-1881-nov",
    date: "2026-11-20",
    title: "Statement date",
    detail: "Sample card ···· 1881",
    kind: "statement",
  },
  {
    id: "due-4242-nov",
    date: "2026-11-28",
    title: "Card payment due",
    detail: "Sample card ···· 4242",
    kind: "due",
    note: "Unpaid sample HK$ 6,480.",
  },
  {
    id: "due-1881-dec",
    date: "2026-12-08",
    title: "Card payment due",
    detail: "Sample card ···· 1881",
    kind: "due",
    note: "Unpaid sample HK$ 2,120.",
  },
  {
    id: "due-3301-dec",
    date: "2026-12-12",
    title: "Card payment due",
    detail: "Sample card ···· 3301",
    kind: "due",
    note: "Unpaid sample HK$ 980.",
  },
  {
    id: "stmt-4242-dec",
    date: "2026-12-15",
    title: "Statement date",
    detail: "Sample card ···· 4242",
    kind: "statement",
  },
]

export type Holding = {
  id: string
  name: string
  pair: string
  ticker: string
  valueLabel: string
  change: number
  changeLabel: string
  endLabel: string
  series: number[]
  kind: "Funds" | "Cash"
}

export const HOLDINGS: Holding[] = [
  {
    id: "equity",
    name: "Global Equity",
    pair: "FUND/HKD",
    ticker: "EQTY",
    valueLabel: "HK$ 109,687.60",
    change: 1.09,
    changeLabel: "+1.09%",
    endLabel: "+0.04%",
    series: [20, 24, 22, 30, 26, 28, 36, 32, 40, 38, 46, 44, 52],
    kind: "Funds",
  },
  {
    id: "bond",
    name: "Asia Bond Ladder",
    pair: "BOND/HKD",
    ticker: "BOND",
    valueLabel: "HK$ 2,687.63",
    change: -2.01,
    changeLabel: "−2.01%",
    endLabel: "−0.03%",
    series: [40, 36, 38, 30, 34, 28, 32, 26, 30, 24, 28, 22, 20],
    kind: "Funds",
  },
]

export type MarketRow = {
  id: string
  rank: string
  name: string
  ticker: string
  price: string
  week: number
  weekLabel: string
  month: number
  monthLabel: string
  kind: "Funds" | "Cash"
}

export const MARKET_ROWS: MarketRow[] = [
  {
    id: "m1",
    rank: "#1",
    name: "Global Equity",
    ticker: "EQTY",
    price: "HK$ 102,648.00",
    week: 5.24,
    weekLabel: "+5.24%",
    month: -0.13,
    monthLabel: "−0.13%",
    kind: "Funds",
  },
  {
    id: "m2",
    rank: "#2",
    name: "HKD Cash",
    ticker: "CASH",
    price: "HK$ 86,400.00",
    week: 0.18,
    weekLabel: "+0.18%",
    month: 0.25,
    monthLabel: "+0.25%",
    kind: "Cash",
  },
  {
    id: "m3",
    rank: "#3",
    name: "Asia Bond Ladder",
    ticker: "BOND",
    price: "HK$ 53,529.42",
    week: 3.92,
    weekLabel: "+3.92%",
    month: -1.78,
    monthLabel: "−1.78%",
    kind: "Funds",
  },
  {
    id: "m4",
    rank: "#4",
    name: "Dividend Fund",
    ticker: "DIV",
    price: "HK$ 41,175.00",
    week: -3.44,
    weekLabel: "−3.44%",
    month: 7.85,
    monthLabel: "+7.85%",
    kind: "Funds",
  },
]

export type Bill = {
  id: string
  name: string
  dueOn: string
  due: string
  amount: string
  status: string
}

export const BILLS: Bill[] = [
  {
    id: "rent",
    name: "Rent",
    dueOn: "2026-12-01",
    due: "1 Dec",
    amount: "HK$ 18,000",
    status: "Scheduled",
  },
  {
    id: "power",
    name: "Electricity",
    dueOn: "2026-11-18",
    due: "18 Nov",
    amount: "HK$ 640",
    status: "Upcoming",
  },
  {
    id: "mobile",
    name: "Mobile",
    dueOn: "2026-11-21",
    due: "21 Nov",
    amount: "HK$ 198",
    status: "Upcoming",
  },
  {
    id: "cover",
    name: "Insurance",
    dueOn: "2026-12-02",
    due: "2 Dec",
    amount: "HK$ 1,250",
    status: "Scheduled",
  },
]
