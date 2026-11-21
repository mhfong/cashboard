import { describe, expect, it } from "vitest"
import {
  assessHealth,
  layoutPie,
  nextRisk,
  placeEvents,
  type TimelineEvent,
} from "@/obsidian/model.ts"

const items = [
  { id: "food", label: "Food", value: 250 },
  { id: "home", label: "Home", value: 750 },
  { id: "bills", label: "Bills", value: 100 },
]

describe("layoutPie", () => {
  it("sorts active slices largest to smallest and colors by spectrum rank", () => {
    const { slices, activeTotal } = layoutPie(items, new Set(), "donut")
    expect(activeTotal).toBe(1100)
    expect(slices.map((slice) => slice.label)).toEqual(["Home", "Food", "Bills"])
    expect(slices.map((slice) => slice.color)).toEqual([
      "#f07178",
      "#e59960",
      "#ecc46b",
    ])
    expect(slices[0]?.path.startsWith("M")).toBe(true)
  })

  it("re-sorts and re-colors after a slice is hidden", () => {
    const { slices, activeTotal } = layoutPie(items, new Set(["home"]), "donut")
    expect(activeTotal).toBe(350)
    expect(slices.filter((slice) => slice.active).map((slice) => slice.label)).toEqual([
      "Food",
      "Bills",
    ])
    expect(slices.find((slice) => slice.id === "food")?.color).toBe("#f07178")
    expect(slices.find((slice) => slice.id === "home")?.active).toBe(false)
  })
})

describe("assessHealth", () => {
  const events: TimelineEvent[] = [
    {
      id: "due",
      lane: "cards",
      title: "Card payment due",
      detail: "4242",
      date: "2026-11-28",
      severity: "critical",
    },
    {
      id: "bill",
      lane: "bills",
      title: "Electricity",
      detail: "bill",
      date: "2026-11-18",
      severity: "warning",
    },
    {
      id: "past",
      lane: "cards",
      title: "Statement",
      detail: "past",
      date: "2026-10-12",
      severity: "nominal",
    },
  ]

  it("uses the highest-severity event after the now line", () => {
    const placed = placeEvents(events, "2026-11-09", 90)
    const health = assessHealth(placed.events, placed.nowPct, null)
    expect(health.level).toBe("critical")
    expect(health.score).toBeGreaterThanOrEqual(80)
    expect(health.driver?.id).toBe("due")
    expect(health.upcoming.every((event) => event.positionPct > placed.nowPct)).toBe(true)
  })

  it("cycles warning, critical, then healthy", () => {
    expect(nextRisk("warning")).toBe("critical")
    expect(nextRisk("critical")).toBe("healthy")
    expect(nextRisk("healthy")).toBe("warning")
    const placed = placeEvents(events, "2026-11-09", 90)
    const healthy = assessHealth(placed.events, placed.nowPct, "healthy")
    expect(healthy.level).toBe("healthy")
    expect(healthy.score).toBeLessThanOrEqual(25)
  })
})
