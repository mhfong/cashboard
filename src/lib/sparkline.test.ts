import { describe, expect, it } from "vitest"
import { candleTone } from "@/lib/candles.ts"
import { scaleSeries, smoothPath } from "@/lib/sparkline.ts"

describe("sparkline geometry", () => {
  it("maps higher values to a higher point on the chart", () => {
    const points = scaleSeries([1, 2, 3], 100, 50, 0)
    const first = points[0]
    const last = points[2]
    expect(first).toBeDefined()
    expect(last).toBeDefined()
    expect(last!.y).toBeLessThan(first!.y)
    expect(smoothPath(points)).toContain("M")
    expect(smoothPath([])).toBe("")
  })
})

describe("candleTone", () => {
  it("marks a rising candle up and a falling candle down", () => {
    expect(candleTone({ open: 1, high: 3, low: 1, close: 2 })).toBe("up")
    expect(candleTone({ open: 3, high: 3, low: 1, close: 1 })).toBe("down")
  })
})
