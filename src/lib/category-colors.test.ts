import { describe, expect, it } from "vitest"
import {
  CATEGORY_REFERENCE_COLORS,
  categoryColor,
} from "@/lib/category-colors.ts"

describe("categoryColor", () => {
  it("uses the reference name and hex for each sample category", () => {
    expect(categoryColor("Food")).toBe("#f07178")
    expect(categoryColor("Transport")).toBe("#76b9f0")
    expect(categoryColor("Home")).toBe("#68d391")
    expect(categoryColor("Bills")).toBe("#ecc46b")
    expect(categoryColor("Card Collecting")).toBe("#a78bfa")
    expect(categoryColor("Travel")).toBe("#56d4c8")
    expect(categoryColor("Gambling")).toBe(CATEGORY_REFERENCE_COLORS.Gambling)
    expect(categoryColor("Unknown")).toBe(CATEGORY_REFERENCE_COLORS.Other)
  })
})
