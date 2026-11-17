/** Reference category tones. Hex values are measured, not approximated. */
export const CATEGORY_REFERENCE_COLORS = {
  "Card Collecting": "#a78bfa",
  Food: "#f07178",
  Travel: "#56d4c8",
  Other: "#64748b",
  Home: "#68d391",
  Bills: "#ecc46b",
  Transport: "#76b9f0",
  Gambling: "#a78bfa",
  Tax: "#e59960",
} as const

/** Sample expense categories, each named to match its reference color. */
export const SAMPLE_CATEGORY_COLORS = {
  Food: CATEGORY_REFERENCE_COLORS.Food,
  Transport: CATEGORY_REFERENCE_COLORS.Transport,
  Home: CATEGORY_REFERENCE_COLORS.Home,
  Bills: CATEGORY_REFERENCE_COLORS.Bills,
  "Card Collecting": CATEGORY_REFERENCE_COLORS["Card Collecting"],
  Travel: CATEGORY_REFERENCE_COLORS.Travel,
} as const

export function categoryColor(name: string): string {
  if (name in SAMPLE_CATEGORY_COLORS) {
    return SAMPLE_CATEGORY_COLORS[name as keyof typeof SAMPLE_CATEGORY_COLORS]
  }
  if (name in CATEGORY_REFERENCE_COLORS) {
    return CATEGORY_REFERENCE_COLORS[name as keyof typeof CATEGORY_REFERENCE_COLORS]
  }
  return CATEGORY_REFERENCE_COLORS.Other
}
