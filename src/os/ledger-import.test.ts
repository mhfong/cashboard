import { describe, expect, it } from "vitest"
import { comboAxis } from "@/os/logic.ts"
import { chartsFromTransactions, parseLedgerCsv, parseLedgerDate } from "@/os/ledger-import.ts"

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
      category: "Income",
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
})

describe("comboAxis", () => {
  it("keeps the dummy chart scale when values fit", () => {
    expect(comboAxis(58000)).toEqual({ maxVal: 65000, ticks: [65000, 50000, 35000, 20000, 0] })
  })
})
