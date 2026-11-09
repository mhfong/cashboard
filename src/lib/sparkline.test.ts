import { describe, expect, it } from "vitest"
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
