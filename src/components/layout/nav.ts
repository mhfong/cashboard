import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  CreditCard,
  House,
  Settings,
  type LucideIcon,
} from "lucide-react"

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
}

export type NavGroup = {
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [{ to: "/dashboard", label: "Dashboard", icon: House }],
  },
  {
    label: "Money",
    items: [
      { to: "/transactions", label: "Transactions", icon: ArrowLeftRight },
      { to: "/billing", label: "Billing", icon: CreditCard },
    ],
  },
  {
    label: "Portfolio",
    items: [{ to: "/investment", label: "Investment", icon: ChartNoAxesCombined }],
  },
  {
    label: "Account",
    items: [{ to: "/settings", label: "Settings", icon: Settings }],
  },
]

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items)

export const PAGE_CRUMBS: Record<string, [string, string]> = {
  "/dashboard": ["Overview", "Dashboard"],
  "/transactions": ["Money", "Transactions"],
  "/billing": ["Money", "Billing"],
  "/investment": ["Portfolio", "Investment"],
  "/settings": ["Account", "Settings"],
}
