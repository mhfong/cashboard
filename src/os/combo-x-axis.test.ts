import { describe, expect, it } from "vitest"
import { comboXAxisLayout } from "@/os/format.ts"

const YTD_LABELS = [
  "Jan26",
  "Feb26",
  "Mar26",
  "Apr26",
  "May26",
  "Jun26",
  "Jul26",
  "Aug26",
  "Sep26",
  "Oct26",
  "Nov26",
  "Dec26",
]

describe("comboXAxisLayout", () => {
  it("keeps full MonYY labels and omits the top year band on wide viewports or unmeasured layouts", () => {
    expect(comboXAxisLayout(YTD_LABELS, 0)).toEqual({
      mode: "full",
      tickLabels: YTD_LABELS,
      yearRuns: [],
    })
    expect(comboXAxisLayout(YTD_LABELS, 720)).toEqual({
      mode: "full",
      tickLabels: YTD_LABELS,
      yearRuns: [],
    })
  })

  it("drops the year to the top band and uses short month names on medium widths", () => {
    const res = comboXAxisLayout(YTD_LABELS, 420)
    expect(res.mode).toBe("short")
    expect(res.tickLabels).toEqual([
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
    ])
    expect(res.yearRuns).toEqual([{ year: "2026", display: "2026", startIndex: 0, count: 12 }])
  })

  it("switches to numeric month digits and groups multiple years on narrow phone widths", () => {
    const labels = ["Dec25", ...YTD_LABELS]
    const res = comboXAxisLayout(labels, 290)
    expect(res.mode).toBe("digit")
    expect(res.tickLabels).toEqual(["12", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"])
    expect(res.yearRuns).toEqual([
      { year: "2025", display: "'25", startIndex: 0, count: 1 },
      { year: "2026", display: "2026", startIndex: 1, count: 12 },
    ])
  })
})
