import { describe, expect, it } from "vitest"
import { CASH_ACCOUNTS, CREDIT_CARDS, BILLS, TODAY_ISO } from "@/os/dummy.ts"
import { borrowDescriptionForCard, computeKpiDeltas, computeKpis, evaluateFinancialHealth } from "@/os/logic.ts"

describe("2-state financial health", () => {
  it("is Critical · Due Soon on the dummy November 2026 dataset", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: CASH_ACCOUNTS,
      creditCards: CREDIT_CARDS,
      bills: BILLS,
      todayISO: TODAY_ISO,
    })
    expect(result.isCritical).toBe(true)
    expect(result.isAtRisk).toBe(true)
    expect(result.statusLabel).toBe("Critical · Due Soon")
    expect(result.nextCard?.name).toBe("HSBC Red")
    expect(result.nextAction.title).toContain("HSBC Red")
  })

  it("is Normal · Cash Ready when due is more than 3 days away and cash covers due", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: CASH_ACCOUNTS,
      creditCards: CREDIT_CARDS.map((card) => ({ ...card, dueDate: "2026-12-20" })),
      bills: BILLS,
      todayISO: TODAY_ISO,
    })
    expect(result.isCritical).toBe(false)
    expect(result.statusLabel).toBe("Healthy · Cash Ready")
  })

  it("is Normal · Borrow Ready when cash alone is short but borrowable cards cover the next due", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: [{ balance: 1000 }],
      creditCards: CREDIT_CARDS.map((card) => ({ ...card, dueDate: "2026-12-20" })),
      bills: BILLS,
      todayISO: TODAY_ISO,
    })
    expect(result.isCritical).toBe(false)
    expect(result.enoughTotal).toBe(false)
    expect(result.enoughWithBorrow).toBe(true)
    expect(result.availableBorrow).toBe(55000)
    expect(result.statusLabel).toBe("Healthy · Borrow Ready")
  })

  it("is Critical · Cash Shortfall when cash plus all borrowable cards still do not cover the next due", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: [{ balance: 1000 }],
      creditCards: CREDIT_CARDS.map((card) => ({
        ...card,
        dueDate: "2026-12-20",
        borrowedThisCycle: true,
      })),
      bills: BILLS,
      todayISO: TODAY_ISO,
    })
    expect(result.isCritical).toBe(true)
    expect(result.availableBorrow).toBe(0)
    expect(result.enoughWithBorrow).toBe(false)
    expect(result.statusLabel).toBe("Critical · Cash Shortfall")
  })

  it("allows borrowing again in a new month even when previous-month borrow is still Pending if credit limit allows", () => {
    const cards = CREDIT_CARDS.map((card) => ({
      ...card,
      dueDate: "2026-12-20",
      borrowedThisCycle: card.name === "HSBC Red",
      maxBorrowCredit: card.name === "HSBC Red" ? 20000 : 0,
    }))
    const result = evaluateFinancialHealth({
      cashAccounts: [{ balance: 1000 }],
      creditCards: cards,
      bills: BILLS,
      transactions: [
        {
          id: "tx-prev-loan",
          date: "2026-10-21",
          description: "Payme Max Borrow Cash",
          category: "Loan",
          source: "HSBC Red",
          amount: -20000,
          status: "Pending",
        },
      ],
      todayISO: TODAY_ISO,
    })
    expect(result.availableBorrow).toBe(20000)
    expect(result.isCritical).toBe(false)
    expect(result.statusLabel).toBe("Healthy · Borrow Ready")
  })

  it("excludes a card from availableBorrow when already borrowed in the current month", () => {
    const cards = CREDIT_CARDS.map((card) => ({
      ...card,
      dueDate: "2026-12-20",
      maxBorrowCredit: card.name === "HSBC Red" ? 20000 : 0,
    }))
    const result = evaluateFinancialHealth({
      cashAccounts: [{ balance: 1000 }],
      creditCards: cards,
      bills: BILLS,
      transactions: [
        {
          id: "tx-cur-loan",
          date: "2026-11-05",
          description: "Payme Max Borrow Cash",
          category: "Loan",
          source: "HSBC Red",
          amount: -20000,
          status: "Pending",
        },
      ],
      todayISO: TODAY_ISO,
    })
    expect(result.availableBorrow).toBe(0)
    expect(result.isCritical).toBe(true)
    expect(result.statusLabel).toBe("Critical · Cash Shortfall")
  })

  it("is Normal · Clear when all cards are paid even if dueDate is within 3 days", () => {
    const result = evaluateFinancialHealth({
      cashAccounts: [{ balance: 0 }],
      creditCards: CREDIT_CARDS.map((card) => ({
        ...card,
        statementBalance: 0,
        unpaidBalance: 0,
        paidThisCycle: true,
      })),
      bills: BILLS,
      todayISO: TODAY_ISO,
    })
    expect(result.isCritical).toBe(false)
    expect(result.statusLabel).toBe("Healthy · Clear")
  })

  it("accounts for expected future income this month when payday is on or before next due", () => {
    const cards = CREDIT_CARDS.map((card) => ({
      ...card,
      dueDate: "2027-01-08",
      statementBalance: card.name === "SC Mastercard" ? 60000 : 0,
      unpaidBalance: card.name === "SC Mastercard" ? 60000 : 0,
      borrowedThisCycle: true,
    }))
    const result = evaluateFinancialHealth({
      cashAccounts: [{ balance: 41551.93 }],
      creditCards: cards,
      bills: BILLS,
      transactions: [
        {
          id: "tx-nov-sal",
          date: "2026-11-27",
          description: "Monthly Salary",
          category: "Salary",
          source: "FPS",
          amount: 30000,
          status: "Settled",
        },
      ],
      incomeDay: 28,
      todayISO: "2026-12-05",
    })
    expect(result.expectedIncome).toBe(30000)
    expect(result.availableBorrow).toBe(0)
    expect(result.isCritical).toBe(false)
    expect(result.statusLabel).toBe("Healthy · Income Ready")
  })

  it("does not double-count salary if this month's salary is already received", () => {
    const cards = CREDIT_CARDS.map((card) => ({
      ...card,
      dueDate: "2027-01-08",
      statementBalance: card.name === "SC Mastercard" ? 60000 : 0,
      unpaidBalance: card.name === "SC Mastercard" ? 60000 : 0,
      borrowedThisCycle: true,
    }))
    const result = evaluateFinancialHealth({
      cashAccounts: [{ balance: 41551.93 }],
      creditCards: cards,
      bills: BILLS,
      transactions: [
        {
          id: "tx-dec-sal",
          date: "2026-12-01",
          description: "Monthly Salary",
          category: "Salary",
          source: "FPS",
          amount: 30000,
          status: "Settled",
        },
      ],
      incomeDay: 28,
      todayISO: "2026-12-05",
    })
    expect(result.expectedIncome).toBe(0)
    expect(result.isCritical).toBe(true)
    expect(result.statusLabel).toBe("Critical · Cash Shortfall")
  })

  it("ignores this month's future income if payday falls after the next due date", () => {
    const cards = CREDIT_CARDS.map((card) => ({
      ...card,
      dueDate: "2026-12-20",
      statementBalance: card.name === "SC Mastercard" ? 60000 : 0,
      unpaidBalance: card.name === "SC Mastercard" ? 60000 : 0,
      borrowedThisCycle: true,
    }))
    const result = evaluateFinancialHealth({
      cashAccounts: [{ balance: 41551.93 }],
      creditCards: cards,
      bills: BILLS,
      transactions: [
        {
          id: "tx-nov-sal",
          date: "2026-11-27",
          description: "Monthly Salary",
          category: "Salary",
          source: "FPS",
          amount: 30000,
          status: "Settled",
        },
      ],
      incomeDay: 28,
      todayISO: "2026-12-05",
    })
    expect(result.expectedIncome).toBe(0)
    expect(result.isCritical).toBe(true)
    expect(result.statusLabel).toBe("Critical · Cash Shortfall")
  })
})

describe("computeKpis", () => {
  it("computes monthlyExpense and monthlySaving as all-time monthly averages", () => {
    const kpis = computeKpis(
      [{ balance: 10000 }],
      [],
      [],
      [
        { label: "Oct26", income: 50000, expense: 20000 },
        { label: "Nov26", income: 40000, expense: 10000 },
        { label: "Dec26", income: 0, expense: 900 },
      ],
      0,
      0
    )
    expect(kpis.cashFlow).toBe(10000)
    expect(kpis.totalCash).toBe(10000)
    expect(kpis.monthlyExpense).toBe(10300)
    expect(kpis.monthlySaving).toBe(19700)
  })

  it("maps the 4 cards to their unified borrow descriptions", () => {
    expect(borrowDescriptionForCard("DBS Eminent")).toBe("DBS Max Borrow Cash")
    expect(borrowDescriptionForCard("HSBC Red")).toBe("Payme Max Borrow Cash")
    expect(borrowDescriptionForCard("MOX")).toBe("MOX Max Borrow Cash")
    expect(borrowDescriptionForCard("SC")).toBe("SC Pay Max Borrow Cash")
    expect(borrowDescriptionForCard("SC Mastercard")).toBe("SC Pay Max Borrow Cash")
  })

  it("computes totalDebt from unpaid card balances, totalLoan from Pending Loan expenses, and aligns netBalance", () => {
    const kpis = computeKpis(
      [{ balance: 41551.93 }],
      [{ balance: 10000 }],
      [
        {
          id: "cc-1",
          name: "HSBC Red",
          creditLimit: 120000,
          statementBalance: 85000,
          postStatementSpent: 5880,
          unpaidBalance: 90880,
          statementDate: "2026-11-20",
          dueDate: "2026-11-26",
          maxBorrowCredit: 0,
          paidThisCycle: false,
          borrowScheduled: false,
          borrowedThisCycle: false,
        },
      ],
      [
        { label: "Oct26", income: 40000, expense: 10000 },
        { label: "Nov26", income: 50000, expense: 20000 },
      ],
      0,
      0,
      [
        { category: "Loan", status: "Pending", amount: -10000 },
        { category: "Loan", status: "Pending", amount: -5000 },
        { category: "Loan", status: "Pending", amount: -60000 },
        { category: "Loan", status: "Pending", amount: -10000 },
        { category: "Loan", status: "Paid", amount: -25000 },
        { category: "Loan", status: "Cleared", amount: 10000 },
        { category: "Travel", status: "Pending", amount: -5880 },
      ]
    )
    expect(kpis.totalDebt).toBe(90880)
    expect(kpis.totalLoan).toBe(85000)
    expect(kpis.cashFlow).toBe(41551.93)
    expect(kpis.totalCash).toBe(41551.93)
    expect(kpis.netBalance).toBeCloseTo(41551.93 + 10000 - 90880, 2)
  })

  it("computes percentage change vs last month for all 6 KPIs from transactions", () => {
    const txs = [
      { date: "2026-10-15", category: "Salary", status: "Settled", amount: 50000 },
      { date: "2026-10-20", category: "Food", status: "Paid", amount: -10000 },
      { date: "2026-10-22", category: "Loan", status: "Pending", amount: -5000 },
      { date: "2026-11-15", category: "Salary", status: "Settled", amount: 60000 },
      { date: "2026-11-20", category: "Food", status: "Paid", amount: -20000 },
      { date: "2026-11-22", category: "IBKR Deposit", status: "Settled", amount: -10000 },
    ]
    const kpis = computeKpis(
      [{ balance: 100000 }],
      [{ balance: 50000 }],
      [],
      [{ label: "Nov26", income: 60000, expense: 20000 }],
      0,
      0,
      txs
    )
    const deltas = computeKpiDeltas(kpis, txs, "2026-11-23")
    expect(deltas["cash-flow"]).toEqual({ pct: 42.9, up: true })
    expect(deltas["monthly-loan"]).toEqual({ pct: 0, up: true })
    expect(deltas["investment-balance"]).toEqual({ pct: 25, up: true })
    expect(deltas["monthly-expense"]).toEqual({ pct: 50, up: true })
    expect(deltas["monthly-saving"]).toEqual({ pct: 0, up: true })
    expect(deltas["net-balance"].pct).toBeCloseTo(36.4, 1)
  })

  it("ignores Pending Loan transactions when computing the Total Debt percentage change", () => {
    const txs = [
      { date: "2026-11-10", category: "Food", status: "Pending", amount: -1000 },
      { date: "2026-11-23", category: "Loan", status: "Pending", amount: -43500 },
    ]
    const kpis = computeKpis(
      [{ balance: 50000 }],
      [],
      [
        {
          id: "c1",
          name: "HSBC Red",
          creditLimit: 100000,
          statementBalance: 2000,
          postStatementSpent: 43500,
          unpaidBalance: 45500,
          statementDate: "2026-11-20",
          dueDate: "2026-11-26",
          maxBorrowCredit: 43500,
          paidThisCycle: false,
          borrowScheduled: false,
          borrowedThisCycle: true,
        },
      ],
      [{ label: "Nov26", income: 50000, expense: 1000 }],
      0,
      0,
      txs
    )
    const deltas = computeKpiDeltas(kpis, txs, "2026-11-23")
    expect(kpis.totalDebt).toBe(45500)
    expect(kpis.totalLoan).toBe(43500)
    // Non-loan debt grew from 1000 to 2000 (+100%), without being inflated by the 43500 Loan
    expect(deltas["monthly-loan"]).toEqual({ pct: 100, up: true })
  })
})
