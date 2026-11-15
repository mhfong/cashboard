import { describe, expect, it } from "vitest"
import {
  CATEGORY_REFERENCE_COLORS,
  categoryColor,
} from "@/lib/category-colors.ts"

describe("categoryColor", () => {
  it("uses the reference name and hex for each sample category", () => {
    expect(categoryColor("Food")).toBe("#ED7470")
    expect(categoryColor("Transport")).toBe("#7DB4F9")
    expect(categoryColor("Home")).toBe("#6CA963")
    expect(categoryColor("Bills")).toBe("#BE923D")
    expect(categoryColor("Card Collecting")).toBe("#D7BEF7")
    expect(categoryColor("Travel")).toBe("#458EF7")
    expect(categoryColor("Gambling")).toBe(CATEGORY_REFERENCE_COLORS.Gambling)
    expect(categoryColor("Unknown")).toBe(CATEGORY_REFERENCE_COLORS.Other)
  })
})
