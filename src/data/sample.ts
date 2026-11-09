import type { Candle } from "@/lib/candles.ts"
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

export const KPI_SERIES = {
  balance: [18, 22, 19, 28, 24, 21, 30, 27, 34, 31, 38, 36, 44],
  spending: [30, 26, 32, 24, 28, 20, 25, 22, 27, 18, 23, 19, 16],
  pnl: [10, 14, 12, 18, 15, 16, 22, 19, 24, 23, 28, 26, 32],
}

export const SAMPLE_CANDLES: Candle[] = [
  { open: 12, high: 16, low: 11, close: 15 },
  { open: 15, high: 18, low: 14, close: 17 },
  { open: 17, high: 19, low: 13, close: 14 },
  { open: 14, high: 15, low: 10, close: 11 },
  { open: 11, high: 16, low: 11, close: 15 },
  { open: 15, high: 21, low: 14, close: 20 },
  { open: 20, high: 22, low: 16, close: 17 },
  { open: 17, high: 18, low: 12, close: 13 },
  { open: 13, high: 19, low: 13, close: 18 },
  { open: 18, high: 23, low: 17, close: 22 },
  { open: 22, high: 24, low: 18, close: 19 },
  { open: 19, high: 21, low: 15, close: 16 },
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
  due: string
  amount: string
  status: string
}

export const BILLS: Bill[] = [
  {
    id: "rent",
    name: "Rent",
    due: "1 Dec",
    amount: "HK$ 18,000",
    status: "Scheduled",
  },
  {
    id: "power",
    name: "Electricity",
    due: "18 Nov",
    amount: "HK$ 640",
    status: "Upcoming",
  },
  {
    id: "mobile",
    name: "Mobile",
    due: "21 Nov",
    amount: "HK$ 198",
    status: "Upcoming",
  },
  {
    id: "cover",
    name: "Insurance",
    due: "2 Dec",
    amount: "HK$ 1,250",
    status: "Scheduled",
  },
]
