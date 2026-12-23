import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { useNavigate } from "react-router"
import { motion, useReducedMotion } from "framer-motion"
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard as CreditCardIcon,
  Eye,
  EyeClosed,
  LayoutDashboard,
  Moon,
  ReceiptText,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TrendingUp,
  Undo2,
  Wallet,
} from "lucide-react"
import { AURA_THEMES, useAppearance } from "@/os/appearance.ts"
import { CategoryIcon } from "@/os/BrandMark.tsx"
import { formatHkdInt, formatSignedHkdDec } from "@/os/format.ts"
import { categoryMeta, getCardStatementDue } from "@/os/logic.ts"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import { useOs } from "@/os/store.tsx"
import { useTransactionActions } from "@/os/use-transaction-actions.ts"
import { useBackdropClose } from "@/lib/use-backdrop-close.ts"
import { cn } from "@/lib/utils.ts"

type CommandItem = {
  id: string
  group: string
  title: string
  subtitle?: string
  keywords: string
  rightBadge?: string
  rightClass?: string
  icon: ReactNode
  onSelect: () => void
}

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const reduce = useReducedMotion()
  const backdrop = useBackdropClose(onClose)
  if (!open || typeof document === "undefined") return null

  return createPortal(
    <div
      className="modal-backdrop fixed inset-0 z-[65] flex items-start justify-center px-3.5 pt-[10vh] sm:px-6 sm:pt-[13vh]"
      {...backdrop}
    >
      <CommandPalettePanel onClose={onClose} reduce={Boolean(reduce)} />
    </div>,
    document.body
  )
}

function CommandPalettePanel({
  onClose,
  reduce,
}: {
  onClose: () => void
  reduce: boolean
}) {
  const os = useOs()
  const navigate = useNavigate()
  const { mode, aura, toggleColorMode, setAuraTheme } = useAppearance()
  const { openEdit } = useTransactionActions()
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => inputRef.current?.focus())
    return () => window.cancelAnimationFrame(raf)
  }, [])

  const allItems = useMemo<CommandItem[]>(() => {
    const firstCard = os.creditCards[0]?.name ? canonicalPaymentMethod(os.creditCards[0].name) : ""
    const currentAuraIdx = AURA_THEMES.findIndex((t) => t.id === aura)
    const nextAura = AURA_THEMES[(currentAuraIdx + 1) % AURA_THEMES.length] ?? AURA_THEMES[0]

    const actions: CommandItem[] = [
      {
        id: "act-new-expense",
        group: "Quick Actions",
        title: "Add New Expense",
        subtitle: "Record card, Octopus, PayMe, FPS or cash spend",
        keywords: "add new expense spend transaction create",
        rightBadge: "Action",
        rightClass: "badge-red",
        icon: <ArrowUpRight className="h-4 w-4 text-accent-red" />,
        onSelect: () => {
          os.setTxModal({
            id: null,
            flow: "expense",
            date: os.todayISO,
            amount: "",
            description: "",
            category: "Food",
            status: firstCard ? "Pending" : "Paid",
            source: firstCard || "FPS",
          })
        },
      },
      {
        id: "act-new-income",
        group: "Quick Actions",
        title: "Add New Income",
        subtitle: "Record salary, dividend, refund or inflow",
        keywords: "add new income salary deposit inflow",
        rightBadge: "Action",
        rightClass: "badge-green",
        icon: <ArrowDownLeft className="h-4 w-4 text-accent-green" />,
        onSelect: () => {
          os.setTxModal({
            id: null,
            flow: "income",
            date: os.todayISO,
            amount: "",
            description: "",
            category: "Salary",
            status: "Paid",
            source: "FPS",
          })
        },
      },
      {
        id: "act-privacy",
        group: "Quick Actions",
        title: os.hideAmounts ? "Show All $ Amounts" : "Mask All $ Amounts (Privacy Mode)",
        subtitle: "Toggle discrete privacy blur across KPIs, tables & charts",
        keywords: "privacy hide show mask amounts eye",
        rightBadge: os.hideAmounts ? "Hidden" : "Visible",
        rightClass: "badge-cyan",
        icon: os.hideAmounts ? (
          <Eye className="h-4 w-4 text-accent-cyan" />
        ) : (
          <EyeClosed className="h-4 w-4 text-accent-cyan" />
        ),
        onSelect: () => os.toggleHideAmounts(),
      },
      {
        id: "act-goals",
        group: "Quick Actions",
        title: "Adjust Budget & Expense Goals",
        subtitle: "Configure monthly category limits, fixed baseline & rollover",
        keywords: "budget goals plan limits projection",
        rightBadge: "Planner",
        rightClass: "badge-orange",
        icon: <SlidersHorizontal className="h-4 w-4 text-accent-orange" />,
        onSelect: () => {
          navigate("/dashboard")
          os.setBudgetModal({})
        },
      },
      {
        id: "act-mode",
        group: "Quick Actions",
        title: mode === "light" ? "Switch to Slate Obsidian (Dark)" : "Switch to Platinum Gold (Light)",
        subtitle: mode === "light" ? "Return to cool-slate dark surfaces" : "Brushed platinum, silver & champagne gold",
        keywords: "theme light dark platinum silver gold mode appearance",
        rightBadge: mode === "light" ? "Dark" : "Light",
        rightClass: "badge-gold",
        icon: mode === "light" ? <Moon className="h-4 w-4 text-accent-orange" /> : <Sun className="h-4 w-4 text-accent-orange" />,
        onSelect: () => {
          toggleColorMode()
          os.toast("Surface Theme Updated", mode === "light" ? "Slate Obsidian (Dark)" : "Platinum Gold (Light)", "badge-gold")
        },
      },
      {
        id: "act-aura",
        group: "Quick Actions",
        title: `Switch Aura Theme → ${nextAura.label}`,
        subtitle: nextAura.subtitle,
        keywords: `theme aura gradient color appearance ${nextAura.label}`,
        rightBadge: "Theme",
        rightClass: "badge-purple",
        icon: <Sparkles className="h-4 w-4 text-accent-purple" />,
        onSelect: () => {
          setAuraTheme(nextAura.id)
          os.toast("Aura Theme Updated", `${nextAura.label} (${nextAura.subtitle})`, "badge-purple")
        },
      },
    ]

    if (os.canUndo) {
      actions.push({
        id: "act-undo",
        group: "Quick Actions",
        title: `Undo ${os.lastUndoLabel ?? "Last Change"}`,
        subtitle: "Revert the most recent ledger action",
        keywords: "undo revert history ctrl z",
        rightBadge: "⌘Z",
        rightClass: "badge-amber",
        icon: <Undo2 className="h-4 w-4 text-accent-amber" />,
        onSelect: () => os.undoLast(),
      })
    }

    const pages: CommandItem[] = [
      {
        id: "nav-dashboard",
        group: "Navigation",
        title: "Dashboard",
        subtitle: "KPIs, Monthly Combo Chart, Category Breakdown & Calendar",
        keywords: "go dashboard home kpi overview",
        rightBadge: formatHkdInt(os.kpis.netBalance),
        rightClass: "badge-purple",
        icon: <LayoutDashboard className="h-4 w-4 text-accent-purple" />,
        onSelect: () => {
          os.resetPageFilters()
          navigate("/dashboard")
        },
      },
      {
        id: "nav-transactions",
        group: "Navigation",
        title: "Transactions",
        subtitle: "Full searchable ledger, filters & pending inbox",
        keywords: "go transactions ledger history search",
        rightBadge: `${os.transactions.length} entries`,
        rightClass: "badge-blue",
        icon: <ReceiptText className="h-4 w-4 text-accent-blue" />,
        onSelect: () => {
          os.resetPageFilters()
          navigate("/transactions")
        },
      },
      {
        id: "nav-billing",
        group: "Navigation",
        title: "Billing & Cash Pools",
        subtitle: "Saving, Octopus, PayMe, Real Cash & Credit Card Timeline",
        keywords: "go billing credit cards cash pools octopus payme timeline",
        rightBadge: `${os.creditCards.length} cards`,
        rightClass: "badge-amber",
        icon: <Wallet className="h-4 w-4 text-accent-amber" />,
        onSelect: () => {
          os.resetPageFilters()
          navigate("/billing")
        },
      },
      {
        id: "nav-investment",
        group: "Navigation",
        title: "Investment Portfolio",
        subtitle: "Performance curve, live holdings & daily PnL calendar",
        keywords: "go investment portfolio stocks ibkr pnl",
        rightBadge: formatHkdInt(os.kpis.investmentBalance),
        rightClass: "badge-green",
        icon: <TrendingUp className="h-4 w-4 text-accent-green" />,
        onSelect: () => {
          os.resetPageFilters()
          navigate("/investment")
        },
      },
      {
        id: "nav-settings",
        group: "Navigation",
        title: "Settings & Appearance",
        subtitle: "Profile initials, Aura theme studio, password & session",
        keywords: "go settings profile password appearance theme logout",
        rightBadge: "OS",
        rightClass: "badge-slate",
        icon: <Settings className="h-4 w-4 text-ink-secondary" />,
        onSelect: () => {
          os.resetPageFilters()
          navigate("/settings")
        },
      },
    ]

    const cards: CommandItem[] = os.creditCards.map((card) => {
      const due = getCardStatementDue(card)
      return {
        id: `card-${card.id}`,
        group: "Credit Cards",
        title: card.name,
        subtitle: `Statement Due ${formatHkdInt(due)} · Due ${card.dueDate}`,
        keywords: `card credit billing ${card.name} ${card.dueDate}`,
        rightBadge: due > 0 ? formatHkdInt(due) : "Settled",
        rightClass: due > 0 ? "badge-amber" : "badge-green",
        icon: <CreditCardIcon className="h-4 w-4 text-accent-amber" />,
        onSelect: () => {
          navigate("/billing")
        },
      }
    })

    const categories: CommandItem[] = os.expenseCategories.map((cat) => {
      const meta = categoryMeta(cat.categoryKey)
      return {
        id: `cat-${cat.id}`,
        group: "Filter Transactions by Category",
        title: `Filter: ${cat.name}`,
        subtitle: `View all ${cat.name} ledger entries`,
        keywords: `category filter ${cat.name} ${cat.categoryKey}`,
        rightBadge: cat.categoryKey,
        rightClass: meta.badge,
        icon: (
          <span style={{ color: meta.color }}>
            <CategoryIcon name={cat.categoryKey} className="h-4 w-4" />
          </span>
        ),
        onSelect: () => {
          os.resetTxFilters()
          os.setTxRange("ALL")
          os.setTxCategory(cat.categoryKey)
          navigate("/transactions")
        },
      }
    })

    const recentTxs: CommandItem[] = os.transactions.slice(0, 25).map((tx) => {
      const meta = categoryMeta(tx.category)
      return {
        id: `tx-${tx.id}`,
        group: "Recent Ledger Entries",
        title: tx.description,
        subtitle: `${tx.date} · ${tx.source} · ${tx.category}`,
        keywords: `tx transaction ${tx.description} ${tx.category} ${tx.source} ${tx.date}`,
        rightBadge: formatSignedHkdDec(tx.amount),
        rightClass: tx.amount < 0 ? "badge-red" : "badge-green",
        icon: (
          <span style={{ color: meta.color }}>
            <CategoryIcon name={tx.category} className="h-4 w-4" />
          </span>
        ),
        onSelect: () => openEdit(tx),
      }
    })

    return [...actions, ...pages, ...cards, ...categories, ...recentTxs]
  }, [aura, mode, navigate, openEdit, os, setAuraTheme, toggleColorMode])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) {
      return allItems.filter(
        (item) =>
          item.group === "Quick Actions" ||
          item.group === "Navigation" ||
          item.group === "Credit Cards"
      )
    }
    const tokens = q.split(/\s+/).filter(Boolean)
    return allItems
      .filter((item) => {
        const hay = `${item.title} ${item.subtitle ?? ""} ${item.keywords}`.toLowerCase()
        return tokens.every((tok) => hay.includes(tok))
      })
      .slice(0, 24)
  }, [allItems, query])

  const clampedIndex = filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : 0

  useEffect(() => {
    const container = listRef.current
    if (!container) return
    const activeEl = container.querySelector<HTMLElement>(`[data-cmd-idx="${clampedIndex}"]`)
    activeEl?.scrollIntoView?.({ block: "nearest" })
  }, [clampedIndex])

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      if (filtered.length > 0) {
        setActiveIndex((prev) => (Math.min(prev, filtered.length - 1) + 1) % filtered.length)
      }
      return
    }
    if (event.key === "ArrowUp") {
      event.preventDefault()
      if (filtered.length > 0) {
        setActiveIndex((prev) => (Math.min(prev, filtered.length - 1) - 1 + filtered.length) % filtered.length)
      }
      return
    }
    if (event.key === "Enter") {
      event.preventDefault()
      const picked = filtered[clampedIndex]
      if (picked) {
        onClose()
        picked.onSelect()
      }
      return
    }
    if (event.key === "Escape") {
      event.preventDefault()
      onClose()
    }
  }

  const grouped = useMemo(() => {
    const groups: { name: string; rows: { item: CommandItem; flatIdx: number }[] }[] = []
    filtered.forEach((item, flatIdx) => {
      const last = groups[groups.length - 1]
      if (last && last.name === item.group) {
        last.rows.push({ item, flatIdx })
      } else {
        groups.push({ name: item.group, rows: [{ item, flatIdx }] })
      }
    })
    return groups
  }, [filtered])

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.975 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
      transition={
        reduce
          ? { duration: 0.08 }
          : { type: "spring", stiffness: 500, damping: 34, mass: 0.7 }
      }
      onClick={(e) => e.stopPropagation()}
      className="saas-card card-tone-purple w-full max-w-xl overflow-hidden shadow-[0_24px_64px_-12px_rgba(0,0,0,0.8)]"
    >
            <div className="flex items-center gap-3 border-b border-subtle/90 px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-accent-orange" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                aria-label="Search commands, pages, cards, or transactions"
                placeholder="Type a command, page, card, category, or merchant…"
                onChange={(e) => {
                  setQuery(e.target.value)
                  setActiveIndex(0)
                }}
                onKeyDown={onInputKeyDown}
                className="min-w-0 flex-1 bg-transparent text-xs text-ink placeholder-ink-muted placeholder:text-xs focus:outline-none sm:text-[13px] sm:placeholder:text-[13px]"
              />
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded border border-subtle bg-elevated/80 px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary hover:border-strong hover:text-ink"
              >
                ESC
              </button>
            </div>

            <div ref={listRef} className="max-h-[58vh] overflow-y-auto p-2">
              {grouped.length === 0 ? (
                <div className="py-10 text-center font-mono text-xs text-ink-muted">
                  No commands or transactions match &ldquo;{query.trim()}&rdquo;
                </div>
              ) : (
                grouped.map((grp) => (
                  <div key={grp.name} className="mb-2 last:mb-0">
                    <div className="px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-ink-subtle uppercase">
                      {grp.name}
                    </div>
                    <div className="space-y-0.5">
                      {grp.rows.map(({ item, flatIdx }) => {
                        const isSelected = flatIdx === clampedIndex
                        return (
                          <button
                            key={item.id}
                            type="button"
                            data-cmd-idx={flatIdx}
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() => {
                              onClose()
                              item.onSelect()
                            }}
                            className={cn(
                              "flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors",
                              isSelected
                                ? "bg-elevated text-ink ring-1 ring-ink/[0.08]"
                                : "text-ink-soft hover:bg-elevated/50"
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-subtle/80 bg-canvas/90">
                                {item.icon}
                              </span>
                              <div className="min-w-0">
                                <div className="truncate text-xs font-medium text-ink">
                                  {item.title}
                                </div>
                                {item.subtitle ? (
                                  <div className="truncate text-[11px] text-ink-muted">
                                    {item.subtitle}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                            {item.rightBadge ? (
                              <span
                                className={cn(
                                  "shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap tabular-nums",
                                  item.rightClass ?? "badge-slate"
                                )}
                              >
                                {item.rightBadge}
                              </span>
                            ) : null}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between border-t border-subtle/80 bg-chrome/60 px-4 py-2 font-mono text-[10px] text-ink-subtle">
              <div className="flex items-center gap-3">
                <span>
                  <kbd className="rounded border border-subtle bg-elevated px-1 py-0.2 text-ink-soft">↑↓</kbd> Navigate
                </span>
                <span>
                  <kbd className="rounded border border-subtle bg-elevated px-1 py-0.2 text-ink-soft">↵</kbd> Select
                </span>
              </div>
              <span className="text-ink-secondary">CashBoard Command OS</span>
            </div>
    </motion.div>
  )
}
