import { describe, expect, it } from "vitest"
import { comboXAxisLayout } from "@/os/format.ts"
import { comboSeries, comboSeriesWindow } from "@/os/logic.ts"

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

describe("comboSeries", () => {
  const fullSeries = ["Nov25", "Dec25", ...YTD_LABELS, "Jan27"].map((label, idx) => ({
    label,
    income: 30000 + idx * 100,
    expense: 15000 + idx * 50,
  }))

  it("returns the trailing 12 months for 12M even across a year boundary", () => {
    const res = comboSeries(fullSeries, "12M", "2027-01-01")
    expect(res).toHaveLength(12)
    expect(res[0]?.label).toBe("Feb26")
    expect(res[res.length - 1]?.label).toBe("Jan27")
  })

  it("returns all points when series has fewer than 12 months for 12M", () => {
    const shortSeries = fullSeries.slice(-4)
    expect(comboSeries(shortSeries, "12M", "2027-01-01")).toEqual(shortSeries)
  })

  it("filters to the current year for YTD and returns everything for ALL", () => {
    expect(comboSeries(fullSeries, "YTD", "2027-01-01").map((p) => p.label)).toEqual(["Jan27"])
    expect(comboSeries(fullSeries, "YTD", "2026-12-31").map((p) => p.label)).toEqual(YTD_LABELS)
    expect(comboSeries(fullSeries, "ALL", "2027-01-01")).toEqual(fullSeries)
  })

  it("slides 12M and YTD month windows cleanly with clamping", () => {
    const latest12 = comboSeriesWindow(fullSeries, "12M", "2027-01-01", 0)
    expect(latest12.maxOffset).toBe(3)
    expect(latest12.points[0]?.label).toBe("Feb26")
    expect(latest12.points[11]?.label).toBe("Jan27")

    const shifted12 = comboSeriesWindow(fullSeries, "12M", "2027-01-01", 2)
    expect(shifted12.offset).toBe(2)
    expect(shifted12.points[0]?.label).toBe("Dec25")
    expect(shifted12.points[11]?.label).toBe("Nov26")

    const clamped12 = comboSeriesWindow(fullSeries, "12M", "2027-01-01", 99)
    expect(clamped12.offset).toBe(3)
    expect(clamped12.points[0]?.label).toBe("Nov25")
    expect(clamped12.points[11]?.label).toBe("Oct26")

    const ytdPrev = comboSeriesWindow(fullSeries, "YTD", "2027-01-01", 1)
    expect(ytdPrev.maxOffset).toBe(2)
    expect(ytdPrev.points.map((p) => p.label)).toEqual(YTD_LABELS)

    const allWin = comboSeriesWindow(fullSeries, "ALL", "2027-01-01", 2)
    expect(allWin.maxOffset).toBe(0)
    expect(allWin.offset).toBe(0)
  })
})
