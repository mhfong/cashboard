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

export const NAV_ITEMS: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: House },
  { to: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { to: "/billing", label: "Billing", icon: CreditCard },
  { to: "/investment", label: "Investment", icon: ChartNoAxesCombined },
  { to: "/settings", label: "Settings", icon: Settings },
]
