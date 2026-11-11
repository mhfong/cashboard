/** Reference category tones. Hex values are measured, not approximated. */
export const CATEGORY_REFERENCE_COLORS = {
  "Card Collecting": "#D7BEF7",
  Food: "#ED7470",
  Travel: "#458EF7",
  Other: "#78838F",
  Home: "#6CA963",
  Bills: "#BE923D",
  Transport: "#7DB4F9",
  Gambling: "#9270DB",
  Tax: "#E9A15F",
} as const

/** Current sample categories mapped onto the reference palette. */
export const SAMPLE_CATEGORY_COLORS = {
  "Food & Dining": CATEGORY_REFERENCE_COLORS.Food,
  Transport: CATEGORY_REFERENCE_COLORS.Transport,
  Rent: CATEGORY_REFERENCE_COLORS.Home,
  Utilities: CATEGORY_REFERENCE_COLORS.Bills,
  Groceries: CATEGORY_REFERENCE_COLORS["Card Collecting"],
  Shopping: CATEGORY_REFERENCE_COLORS.Tax,
} as const

export function categoryColor(name: string): string {
  if (name in SAMPLE_CATEGORY_COLORS) {
    return SAMPLE_CATEGORY_COLORS[name as keyof typeof SAMPLE_CATEGORY_COLORS]
  }
  return CATEGORY_REFERENCE_COLORS.Other
}
