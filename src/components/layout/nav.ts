export type NavTone = "purple" | "blue" | "amber" | "green" | "slate"

export type NavItem = {
  to: string
  label: string
  tone: NavTone
  hint?: string
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", tone: "purple", hint: "G D" },
  { to: "/transactions", label: "Transactions", tone: "blue" },
  { to: "/billing", label: "Billing", tone: "amber" },
  { to: "/investment", label: "Investment", tone: "green" },
  { to: "/settings", label: "Settings", tone: "slate" },
]

export const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/transactions": "Transactions",
  "/billing": "Billing",
  "/investment": "Investment",
  "/settings": "Settings",
}

export const TONE_CLASS: Record<NavTone, string> = {
  purple: "text-accent-purple bg-accent-purple",
  blue: "text-accent-blue bg-accent-blue",
  amber: "text-accent-amber bg-accent-amber",
  green: "text-accent-green bg-accent-green",
  slate: "text-[#94a3b8] bg-[#94a3b8]",
}
