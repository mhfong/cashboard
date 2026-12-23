import type { CSSProperties } from "react"

export type NavTone = "purple" | "blue" | "amber" | "green" | "slate"

export type NavItem = {
  to: string
  label: string
  tone: NavTone
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", tone: "purple" },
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
  slate: "text-ink-secondary bg-accent-slate",
}

export const NAV_TONE_VARS: Record<NavTone, CSSProperties> = {
  purple: {
    ["--nav-tint" as string]: "rgba(167, 139, 250, 0.2)",
    ["--nav-tint-hover" as string]: "rgba(167, 139, 250, 0.1)",
    ["--nav-border" as string]: "rgba(167, 139, 250, 0.36)",
    ["--nav-shadow" as string]: "rgba(167, 139, 250, 0.38)",
    ["--nav-bar" as string]: "rgba(167, 139, 250, 0.75)",
  },
  blue: {
    ["--nav-tint" as string]: "rgba(118, 185, 240, 0.2)",
    ["--nav-tint-hover" as string]: "rgba(118, 185, 240, 0.1)",
    ["--nav-border" as string]: "rgba(118, 185, 240, 0.36)",
    ["--nav-shadow" as string]: "rgba(118, 185, 240, 0.36)",
    ["--nav-bar" as string]: "rgba(118, 185, 240, 0.75)",
  },
  amber: {
    ["--nav-tint" as string]: "rgba(236, 196, 107, 0.2)",
    ["--nav-tint-hover" as string]: "rgba(236, 196, 107, 0.1)",
    ["--nav-border" as string]: "rgba(236, 196, 107, 0.36)",
    ["--nav-shadow" as string]: "rgba(236, 196, 107, 0.36)",
    ["--nav-bar" as string]: "rgba(236, 196, 107, 0.75)",
  },
  green: {
    ["--nav-tint" as string]: "rgba(104, 211, 145, 0.2)",
    ["--nav-tint-hover" as string]: "rgba(104, 211, 145, 0.1)",
    ["--nav-border" as string]: "rgba(104, 211, 145, 0.36)",
    ["--nav-shadow" as string]: "rgba(104, 211, 145, 0.36)",
    ["--nav-bar" as string]: "rgba(104, 211, 145, 0.75)",
  },
  slate: {
    ["--nav-tint" as string]: "rgba(148, 163, 184, 0.18)",
    ["--nav-tint-hover" as string]: "rgba(148, 163, 184, 0.09)",
    ["--nav-border" as string]: "rgba(148, 163, 184, 0.36)",
    ["--nav-shadow" as string]: "rgba(148, 163, 184, 0.3)",
    ["--nav-bar" as string]: "rgba(148, 163, 184, 0.72)",
  },
}
