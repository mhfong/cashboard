import { describe, expect, it } from "vitest"
import { comboLabelToYearMonth, yearMonthToComboLabel } from "@/os/format.ts"
import { canonicalCategory, categoryFromLedger, comboAxis, computeKpis, monthCategorySpend } from "@/os/logic.ts"
import { chartsFromTransactions, parseLedgerCsv, parseLedgerDate } from "@/os/ledger-import.ts"

const REMAP_FIXTURE = `Document ID,amount,category,createdAt,date,description,excludeFromChart,paymentMethod,type,userId
fixture-ent,9,Other,1999-07-01,1999-07-01,fixture beyblade,false,Cash,expense,fixture-user
fixture-film-photo,4,Other,1999-07-02,1999-07-02,film photo,false,Cash,expense,fixture-user
fixture-cardshow,4,Other,1999-07-03,1999-07-03,cardshow,false,Cash,expense,fixture-user
fixture-show,4,Other,1999-07-04,1999-07-04,show,false,Cash,expense,fixture-user
fixture-dup-a,7,Other,1999-07-05,1999-07-05,fixture steam,false,Cash,expense,fixture-user
fixture-dup-b,7,Other,1999-07-01,1999-07-05,fixture steam,false,Cash,expense,fixture-user
fixture-income,11,Other,1999-07-06,1999-07-06,fixture concert,false,Cash,income,fixture-user
fixture-food,6,Food,1999-07-07,1999-07-07,fixture concert,false,Cash,expense,fixture-user
fixture-allow,5,Others,1999-07-08,1999-07-08,fixture-allowlist-only,false,Cash,expense,fixture-user
`

const FIXTURE = `Document ID,amount,category,createdAt,date,description,excludeFromChart,paymentMethod,type,userId
fixture-a,12.5,Food,3 March 1999 at 08:00:00 UTC+8,3 March 1999 at 00:00:00 UTC+8,fixture meal,false,Cash,expense,fixture-user
fixture-b,8,Food,1999-03-04,1999-03-04,fixture snack,,Cash,expense,fixture-user
fixture-c,80,Income,1999-03-05,1999-03-05,fixture credit,false,Cash,income,fixture-user
fixture-d,5,Food,1999-03-06,1999-03-06,fixture hidden,true,Cash,expense,fixture-user
fixture-e,8,Food,1999-03-03,1999-03-04,fixture snack,,Cash,expense,fixture-user
fixture-f,3,Food,,1999-04-01,fixture first,,Cash,expense,fixture-user
fixture-g,3,Food,,1999-04-01,fixture first,,Cash,expense,fixture-user
`

describe("parseLedgerDate", () => {
  it("keeps ISO calendar dates as-is", () => {
    expect(parseLedgerDate("1999-03-04")).toBe("1999-03-04")
  })

  it("reads the Hong Kong calendar day from a UTC+8 clock string", () => {
    expect(parseLedgerDate("3 March 1999 at 00:00:00 UTC+8")).toBe("1999-03-03")
    expect(parseLedgerDate("15 June 2024 at 12:00:00 UTC+8")).toBe("2024-06-15")
  })

  it("does not treat UTC+8 as a negative offset", () => {
    expect(parseLedgerDate("1 January 2026 at 20:00:00 UTC+8")).toBe("2026-01-01")
  })
})

describe("parseLedgerCsv", () => {
  it("maps rows onto the existing transaction shape without copying user ids", () => {
    const { transactions } = parseLedgerCsv(FIXTURE)
    expect(transactions).toHaveLength(5)
    expect(transactions.map((tx) => tx.id)).toEqual([
      "fixture-a",
      "fixture-e",
      "fixture-c",
      "fixture-d",
      "fixture-f",
    ])
    expect(transactions[0]).toMatchObject({
      date: "1999-03-03",
      amount: -12.5,
      category: "Food",
      source: "Cash",
      status: "Paid",
      excludeFromChart: false,
    })
    expect(transactions[2]).toMatchObject({
      amount: 80,
      status: "Settled",
      category: "Others",
    })
    expect(transactions.some((tx) => "userId" in tx)).toBe(false)
    expect(JSON.stringify(transactions)).not.toMatch(/fixture-user/)
  })

  it("drops extra rows that share date amount category description method and type", () => {
    const { transactions } = parseLedgerCsv(FIXTURE)
    const sameKey = transactions.filter((tx) => tx.date === "1999-03-04" && tx.amount === -8)
    expect(sameKey).toHaveLength(1)
    expect(sameKey[0]?.id).toBe("fixture-e")
    expect(transactions.map((tx) => tx.id)).not.toContain("fixture-b")
    expect(transactions.filter((tx) => tx.date === "1999-04-01").map((tx) => tx.id)).toEqual(["fixture-f"])
  })

  it("remaps matching Other expense rows to Entertainment and keeps exclusions", () => {
    const { transactions, catHistory } = parseLedgerCsv(REMAP_FIXTURE, {
      allowlist: ["fixture-allowlist-only"],
    })
    const byId = Object.fromEntries(transactions.map((tx) => [tx.id, tx]))
    expect(byId["fixture-ent"]?.category).toBe("Entertainment")
    expect(byId["fixture-film-photo"]?.category).toBe("Others")
    expect(byId["fixture-cardshow"]?.category).toBe("Others")
    expect(byId["fixture-show"]?.category).toBe("Entertainment")
    expect(byId["fixture-income"]?.category).toBe("Others")
    expect(byId["fixture-food"]?.category).toBe("Food")
    expect(byId["fixture-allow"]?.category).toBe("Entertainment")
    const steam = transactions.filter((tx) => tx.description === "fixture steam")
    expect(steam).toHaveLength(1)
    expect(steam[0]?.id).toBe("fixture-dup-b")
    expect(steam[0]?.category).toBe("Entertainment")
    expect(catHistory[0]?.spentById["cat-entertainment"]).toBe(9 + 4 + 7 + 5)
    expect(catHistory[0]?.spentById["cat-other"]).toBe(4 + 4)
    expect(JSON.stringify(transactions)).not.toMatch(/fixture-user/)
  })

  it("omits excluded rows from charts but keeps them in the ledger", () => {
    const parsed = parseLedgerCsv(FIXTURE)
    expect(parsed.transactions.some((tx) => tx.id === "fixture-d" && tx.excludeFromChart)).toBe(true)
    const march = parsed.monthlySeries.find((point) => point.label === "Mar99")
    expect(march?.income).toBe(80)
    expect(march?.expense).toBe(12.5 + 8)
    const april = parsed.monthlySeries.find((point) => point.label === "Apr99")
    expect(april?.expense).toBe(3)
  })
})

describe("chartsFromTransactions", () => {
  it("folds Other onto the app Others category name", () => {
    expect(canonicalCategory("Other")).toBe("Others")
    expect(canonicalCategory("other")).toBe("Others")
    expect(canonicalCategory("Others")).toBe("Others")
    expect(canonicalCategory("Food")).toBe("Food")
  })

  it("maps income salary descriptions to Salary and remaining Income to Others", () => {
    expect(categoryFromLedger("Income", "income", "fixture salary")).toBe("Salary")
    expect(categoryFromLedger("Income", "income", "Monthly Salary Direct Credit")).toBe("Salary")
    expect(categoryFromLedger("Income", "income", "fixture credit interest")).toBe("Others")
    expect(categoryFromLedger("Food", "income", "dinner")).toBe("Food")
    expect(categoryFromLedger("Income", "expense", "not a payroll")).toBe("Others")
  })

  it("folds Other into the existing Others category for pie spend", () => {
    const charts = chartsFromTransactions([
      {
        id: "fixture-other",
        date: "1999-03-01",
        description: "fixture misc",
        category: "Other",
        status: "Paid",
        amount: -4,
        source: "Cash",
      },
    ])
    expect(charts.catHistory[0]?.spentById["cat-other"]).toBe(4)
  })

  it("excludes Loan, Deposit, and Withdrawal categories from Avg Monthly Saving & Avg Monthly Expense", () => {
    const charts = chartsFromTransactions([
      { id: "t1", date: "2026-10-05", description: "Salary", category: "Salary", status: "Settled", amount: 30000, source: "FPS" },
      { id: "t2", date: "2026-10-10", description: "Lunch", category: "Food", status: "Paid", amount: -10000, source: "Cash" },
      { id: "t3", date: "2026-10-15", description: "Borrow", category: "Loan", status: "Cleared", amount: 60000, source: "SC Mastercard", excludeFromChart: false },
      { id: "t4", date: "2026-11-02", description: "Repay", category: "Loan", status: "Paid", amount: -60000, source: "FPS", excludeFromChart: false },
      { id: "t5", date: "2026-11-05", description: "IBKR", category: "IBKR Deposit", status: "Paid", amount: -20000, source: "IBKR", excludeFromChart: false },
      { id: "t6", date: "2026-11-06", description: "IBKR Out", category: "IBKR Withdrawal", status: "Settled", amount: 5000, source: "IBKR", excludeFromChart: false },
      { id: "t7", date: "2026-11-07", description: "Dinner", category: "Food", status: "Paid", amount: -2000, source: "Cash" },
    ])
    const kpis = computeKpis([], [], [], charts.monthlySeries, 0, 0)
    expect(charts.monthlySeries).toEqual([
      { label: "Oct26", income: 30000, expense: 10000 },
      { label: "Nov26", income: 0, expense: 2000 },
    ])
    expect(kpis.monthlyExpense).toBe(6000)
    expect(kpis.monthlySaving).toBe(9000)
    expect(charts.categories.find((cat) => cat.id === "cat-loan")?.spent).toBe(60000)
  })
})

describe("comboAxis", () => {
  it("keeps the dummy chart scale when values fit", () => {
    expect(comboAxis(58000)).toEqual({ maxVal: 65000, ticks: [65000, 50000, 35000, 20000, 0] })
  })
})

describe("combo month labels", () => {
  it("round-trips combo labels to pie history keys", () => {
    expect(comboLabelToYearMonth("Oct26")).toBe("2026-10")
    expect(yearMonthToComboLabel("2026-10")).toBe("Oct26")
  })
})

describe("monthCategorySpend", () => {
  it("returns 0 for categories with no spend in the selected month instead of leaking latest month totals", () => {
    const charts = chartsFromTransactions([
      { id: "oct-food", date: "2026-10-10", description: "Lunch", category: "Food", status: "Paid", amount: -1000, source: "Cash" },
      { id: "dec-food", date: "2026-12-10", description: "Dinner", category: "Food", status: "Paid", amount: -2000, source: "Cash" },
      { id: "dec-ent", date: "2026-12-12", description: "Concert", category: "Entertainment", status: "Paid", amount: -4832.71, source: "HSBC Red" },
    ])
    const octCats = monthCategorySpend(charts.categories, 0, charts.catHistory)
    expect(octCats.find((c) => c.id === "cat-food")?.spent).toBe(1000)
    expect(octCats.find((c) => c.id === "cat-entertainment")?.spent).toBe(0)
    expect(octCats.find((c) => c.id === "cat-entertainment")?.baseSpent).toBe(0)
    const octTotal = octCats.reduce((sum, c) => sum + c.spent, 0)
    expect(octTotal).toBe(charts.monthlySeries[0]?.expense)
  })
})
