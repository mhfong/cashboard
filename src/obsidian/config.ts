import {
  BILLS,
  CARD_TIMELINE,
  EXPENSE_CATEGORY_SHARES,
  HOLDINGS,
  MONTHLY_FLOW,
  SAMPLE_AS_OF,
  SEED_TRANSACTIONS,
  TOTAL_BALANCE,
  TOTAL_CASH,
  UNPAID_CARD_BILLS,
} from "@/data/sample.ts"
import { categoryAmounts, periodAverages, percentChange } from "@/lib/dashboard.ts"
import type { PieInput, TimelineEvent } from "@/obsidian/model.ts"

const averages = periodAverages(MONTHLY_FLOW)
const categories = categoryAmounts(averages.expense, EXPENSE_CATEGORY_SHARES)

const equity = HOLDINGS[0]?.series ?? []
const bond = HOLDINGS[1]?.series ?? []

export const APP_CONFIG = {
  currency: "HK$",
  asOf: SAMPLE_AS_OF,
  brand: "CashBoard",
  initials: "MF",
  profile: "Personal",
} as const

function monthSeries() {
  return MONTHLY_FLOW.map((month, index) => {
    const equityPoint = equity[equity.length - MONTHLY_FLOW.length + index] ?? 0
    const bondPoint = bond[bond.length - MONTHLY_FLOW.length + index] ?? 0
    const investments = Math.round((equityPoint / 52) * 109_688 + (bondPoint / 40) * 2_688)
    const net = month.income - month.expense
    return {
      ...month,
      net,
      investments,
      savings: Math.max(0, net),
    }
  })
}

const cardLimits: Record<string, number> = {
  "card-4242": 7_000,
  "card-1881": 8_000,
  "card-3301": 5_000,
}

const timeline: TimelineEvent[] = [
  ...CARD_TIMELINE.map((event) => ({
    id: event.id,
    lane: "cards" as const,
    title: event.title,
    detail: event.detail,
    date: event.date,
    severity: event.kind === "due" ? ("critical" as const) : ("nominal" as const),
    amount: UNPAID_CARD_BILLS.find((bill) => event.detail.includes(bill.name.slice(-4)))?.amount,
  })),
  ...BILLS.map((bill) => ({
    id: `bill-${bill.id}`,
    lane: "bills" as const,
    title: bill.name,
    detail: `${bill.amount} · ${bill.status}`,
    date: bill.dueOn,
    severity: "warning" as const,
    amount: Number(bill.amount.replace(/[^\d.]/g, "")),
  })),
  {
    id: "salary-oct",
    lane: "income",
    title: "Salary",
    detail: "Sample deposit",
    date: "2026-10-15",
    severity: "milestone",
    amount: 48_000,
  },
  {
    id: "salary-nov",
    lane: "income",
    title: "Salary",
    detail: "Sample deposit",
    date: "2026-11-15",
    severity: "milestone",
    amount: 48_000,
  },
]

export const DATA = {
  asOf: SAMPLE_AS_OF,
  balance: {
    amount: TOTAL_BALANCE.amount,
    change: percentChange(TOTAL_BALANCE.amount, TOTAL_BALANCE.prior),
  },
  cash: {
    amount: TOTAL_CASH.amount,
    change: percentChange(TOTAL_CASH.amount, TOTAL_CASH.prior),
  },
  averages: {
    income: Math.round(averages.income),
    expense: Math.round(averages.expense),
    saving: Math.round(averages.saving),
    incomeChange: averages.incomeChange,
    expenseChange: averages.expenseChange,
    savingChange: averages.savingChange,
  },
  months: monthSeries(),
  categories: categories.map((item) => ({
    id: item.category,
    label: item.category,
    value: item.amount,
  })) satisfies PieInput[],
  assets: [
    { id: "cash", label: "HKD Cash", value: TOTAL_CASH.amount },
    { id: "equity", label: "Global Equity", value: 109_688 },
    { id: "bond", label: "Asia Bond Ladder", value: 2_688 },
  ] satisfies PieInput[],
  accounts: [
    ...UNPAID_CARD_BILLS.map((card) => ({
      id: card.id,
      code: card.name.slice(-4),
      name: card.name,
      balance: card.amount,
      limit: cardLimits[card.id] ?? card.amount,
    })),
    {
      id: "cash",
      code: "CASH",
      name: "HKD Cash",
      balance: TOTAL_CASH.amount,
      limit: 250_000,
    },
  ],
  timeline,
  flows: [
    { id: "bills", label: "Bills", percent: 12, tone: "amber" },
    { id: "spend", label: "Spending", percent: 48, tone: "red" },
    { id: "invest", label: "Investments", percent: 15, tone: "purple" },
    { id: "save", label: "Savings", percent: 25, tone: "green" },
  ],
  guardrails: [
    {
      id: "due",
      title: "Due-date reminders",
      detail: "Ping 3 days before a bill or card due.",
      on: true,
    },
    {
      id: "cap",
      title: "Spending-cap alert",
      detail: "Warn when a month passes the 3-month average.",
      on: true,
    },
    {
      id: "sweep",
      title: "Sweep surplus to savings",
      detail: "Move leftover income after bills. Preview only.",
      on: false,
    },
    {
      id: "util",
      title: "Credit utilization warning",
      detail: "Flag cards above 65% of the sample limit.",
      on: true,
    },
    {
      id: "autopay",
      title: "Bill autopay",
      detail: "Preview only. Nothing is paid.",
      on: false,
    },
  ],
  ledger: SEED_TRANSACTIONS.map((row) => ({
    id: row.id,
    timestamp: row.date,
    title: row.description,
    category: row.category,
    status: row.amount < 0 ? "Posted" : "Settled",
    amount: row.amount,
  })),
  calendarMonth: { year: 2026, month: 11 },
} as const

export type LedgerRow = {
  id: string
  timestamp: string
  title: string
  category: string
  status: string
  amount: number
}
