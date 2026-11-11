import { describe, expect, it } from "vitest"
import {
  CATEGORY_REFERENCE_COLORS,
  categoryColor,
} from "@/lib/category-colors.ts"

describe("categoryColor", () => {
  it("maps the sample categories onto the measured reference hex values", () => {
    expect(categoryColor("Food & Dining")).toBe("#ED7470")
    expect(categoryColor("Transport")).toBe("#7DB4F9")
    expect(categoryColor("Rent")).toBe("#6CA963")
    expect(categoryColor("Utilities")).toBe("#BE923D")
    expect(categoryColor("Groceries")).toBe("#D7BEF7")
    expect(categoryColor("Shopping")).toBe("#E9A15F")
    expect(categoryColor("Unknown")).toBe(CATEGORY_REFERENCE_COLORS.Other)
  })
})
