import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import {
  BILLS,
  CASH_ACCOUNTS,
  CAT_MONTHLY_HISTORY,
  CREDIT_CARDS,
  DEFAULT_DISPLAY_NAME,
  DEFAULT_KPI_ORDER,
  EXPENSE_CATEGORIES,
  INVESTMENT_ACCOUNTS,
  MONTHLY_SERIES,
  TODAY_ISO,
  TRANSACTIONS,
} from "@/os/dummy.ts"
import { computeInitials } from "@/os/format.ts"
import { parseEntertainmentRemapFile } from "@/os/category-remap.ts"
import { parseLedgerCsv } from "@/os/ledger-import.ts"
import { applyPreviewBalancesOverlay, markPostStatementCardExpenses } from "@/os/preview-balances.ts"
import {
  computeKpis,
  evaluateFinancialHealth,
  validatePasswordChange,
} from "@/os/logic.ts"
import type {
  Bill,
  CardDraft,
  CatDrillItem,
  ComboRange,
  CreditCard,
  ExpenseCategory,
  HealthOverride,
  IbMarket,
  IbPerfRange,
  KpiId,
  LoginMode,
  MonthlyPoint,
  MonthHistory,
  PieShape,
  PieView,
  Timeframe,
  Toast,
  Transaction,
  TxDraft,
  TxFlow,
  TxRange,
} from "@/os/types.ts"

const KPI_ORDER_KEY = "cashboard_kpi_order_v1"
const CAT_ORDER_KEY = "cashboard_cat_order_v1"
const PIE_HIDDEN_KEY = "cashboard_pie_hidden_v1"

function readKpiOrder(): KpiId[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KPI_ORDER_KEY) || "[]") as string[]
    if (!Array.isArray(saved) || !saved.length) return [...DEFAULT_KPI_ORDER]
    const valid = saved.filter((id): id is KpiId =>
      (DEFAULT_KPI_ORDER as readonly string[]).includes(id)
    )
    const missing = DEFAULT_KPI_ORDER.filter((id) => !valid.includes(id))
    return [...valid, ...missing]
  } catch {
    return [...DEFAULT_KPI_ORDER]
  }
}

function readCatOrder(): ExpenseCategory[] {
  const base = EXPENSE_CATEGORIES.map((cat) => ({ ...cat }))
  try {
    const saved = JSON.parse(localStorage.getItem(CAT_ORDER_KEY) || "[]") as string[]
    if (Array.isArray(saved) && saved.length) {
      base.sort((a, b) => {
        const ia = saved.indexOf(a.id)
        const ib = saved.indexOf(b.id)
        return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib)
      })
    }
  } catch {
    // preview-only
  }
  return base
}

function readPieHiddenIds(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(PIE_HIDDEN_KEY) || "[]") as unknown
    if (!Array.isArray(saved)) return []
    return saved.filter((id): id is string => typeof id === "string")
  } catch {
    return []
  }
}

function persistPieHidden(ids: string[]) {
  try {
    localStorage.setItem(PIE_HIDDEN_KEY, JSON.stringify(ids))
  } catch {
    // preview-only
  }
}

function isoDateParts(iso: string) {
  const [year, month, day] = iso.split("-").map((part) => Number.parseInt(part, 10))
  if (!year || !month || !day) return null
  return { year, month, day }
}

type OsContextValue = ReturnType<typeof useOsState>

const OsContext = createContext<OsContextValue | null>(null)

function useOsState() {
  const [loginMode, setLoginMode] = useState<LoginMode>("dev")
  const [sessionPassword, setSessionPassword] = useState("")
  const [displayName, setDisplayName] = useState(DEFAULT_DISPLAY_NAME)
  const [timeframe, setTimeframeState] = useState<Timeframe>("1Y")
  const [comboRange, setComboRange] = useState<ComboRange>("YTD")
  const [cashAccounts, setCashAccounts] = useState(() => CASH_ACCOUNTS.map((a) => ({ ...a })))
  const [investmentAccounts] = useState(() => INVESTMENT_ACCOUNTS.map((a) => ({ ...a })))
  const [expenseCategories, setExpenseCategories] = useState(readCatOrder)
  const [showComboBars, setShowComboBars] = useState(true)
  const [showComboLine, setShowComboLine] = useState(true)
  const [healthSimOverride, setHealthSimOverride] = useState<HealthOverride>(null)
  const [pieView, setPieView] = useState<PieView>("expense")
  const [pieShape, setPieShape] = useState<PieShape>("donut")
  const [catMonthIndex, setCatMonthIndex] = useState(5)
  const [pieHiddenIds, setPieHiddenIdsState] = useState<string[]>(readPieHiddenIds)
  const [pieHoveredId, setPieHoveredId] = useState<string | null>(null)
  const [pieSelectedId, setPieSelectedId] = useState<string | null>(null)
  const [kpiOrder] = useState<KpiId[]>(readKpiOrder)
  const [creditCards, setCreditCards] = useState<CreditCard[]>(
    CREDIT_CARDS.map((card) => ({ ...card }))
  )
  const [bills, setBills] = useState<Bill[]>(BILLS.map((bill) => ({ ...bill })))
  const [transactions, setTransactions] = useState<Transaction[]>(
    TRANSACTIONS.map((tx) => ({ ...tx }))
  )
  const [monthlySeries, setMonthlySeries] = useState<MonthlyPoint[]>(() =>
    MONTHLY_SERIES.map((point) => ({ ...point }))
  )
  const [catMonthlyHistory, setCatMonthlyHistory] = useState<MonthHistory[]>(() =>
    CAT_MONTHLY_HISTORY.map((month) => ({ ...month, spentById: { ...month.spentById } }))
  )
  const [borrowLoanBalance, setBorrowLoanBalance] = useState(10000)
  const [expandedCardIds, setExpandedCardIds] = useState<string[]>([])
  const [tlFilter, setTlFilter] = useState<"all" | "due" | "borrow">("all")
  const [tlRecenter, setTlRecenter] = useState(0)
  const [calYear, setCalYear] = useState(2026)
  const [calMonth, setCalMonth] = useState(10)
  const [selectedCalDay, setSelectedCalDay] = useState(23)
  const [txRange, setTxRange] = useState<TxRange>("ALL")
  const [txFlow, setTxFlow] = useState<TxFlow>("All")
  const [txSearch, setTxSearch] = useState("")
  const [txCategory, setTxCategory] = useState("All")
  const [txDateStart, setTxDateStart] = useState("")
  const [txDateEnd, setTxDateEnd] = useState("")
  const [txReturnContext, setTxReturnContext] = useState<string | null>(null)
  const [ibPerfRange, setIbPerfRange] = useState<IbPerfRange>("YTD")
  const [ibPosMarket, setIbPosMarket] = useState<IbMarket>("All")
  const [ibPosSearch, setIbPosSearch] = useState("")
  const [ibCalYear, setIbCalYear] = useState(2026)
  const [ibCalMonth, setIbCalMonth] = useState(10)
  const [ibCalSelectedDay, setIbCalSelectedDay] = useState(25)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [txModal, setTxModal] = useState<TxDraft | null>(null)
  const [cardModal, setCardModal] = useState<CardDraft | null>(null)
  const [txDrawerId, setTxDrawerId] = useState<string | null>(null)
  const [stmtNotice, setStmtNotice] = useState(false)
  const [deleteTxId, setDeleteTxId] = useState<string | null>(null)
  const [todayISO, setTodayISO] = useState(TODAY_ISO)
  const [viewEpoch, setViewEpoch] = useState(0)

  const initials = computeInitials(displayName)
  useEffect(() => {
    if (!import.meta.env.DEV || import.meta.env.MODE === "test") return
    let cancelled = false
    void (async () => {
      try {
        const [csvResponse, remapResponse, balancesResponse] = await Promise.all([
          fetch("/__local/transactions.csv"),
          fetch("/__local/category-remap.json").catch(() => null),
          fetch("/__local/balances.json").catch(() => null),
        ])
        let overlaidCards: CreditCard[] | null = null
        if (balancesResponse?.ok) {
          try {
            const overlay = applyPreviewBalancesOverlay(
              CASH_ACCOUNTS.map((account) => ({ ...account })),
              CREDIT_CARDS.map((card) => ({ ...card })),
              await balancesResponse.json()
            )
            if (!cancelled) {
              overlaidCards = overlay.creditCards
              setCashAccounts(overlay.cashAccounts)
              setCreditCards(overlay.creditCards)
              if (overlay.previewTodayISO) {
                setTodayISO(overlay.previewTodayISO)
                const parts = isoDateParts(overlay.previewTodayISO)
                if (parts) {
                  setCalYear(parts.year)
                  setCalMonth(parts.month - 1)
                  setSelectedCalDay(parts.day)
                }
              }
            }
          } catch {
            overlaidCards = null
          }
        }
        if (!csvResponse.ok) return
        let remap = {}
        if (remapResponse?.ok) {
          try {
            remap = parseEntertainmentRemapFile(await remapResponse.json())
          } catch {
            remap = {}
          }
        }
        const parsed = parseLedgerCsv(await csvResponse.text(), remap)
        if (cancelled || !parsed.transactions.length) return
        const transactions = overlaidCards
          ? markPostStatementCardExpenses(parsed.transactions, overlaidCards)
          : parsed.transactions
        setTransactions(transactions)
        setMonthlySeries(parsed.monthlySeries)
        setCatMonthlyHistory(parsed.catHistory)
        setExpenseCategories(parsed.categories)
        setCatMonthIndex(Math.max(0, parsed.catHistory.length - 1))
      } catch {
        // Keep dummy data when the gitignored local file is absent.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const kpis = useMemo(
    () =>
      computeKpis(
        cashAccounts,
        investmentAccounts,
        creditCards,
        monthlySeries,
        borrowLoanBalance
      ),
    [cashAccounts, investmentAccounts, creditCards, monthlySeries, borrowLoanBalance]
  )
  const health = useMemo(
    () =>
      evaluateFinancialHealth({
        cashAccounts,
        creditCards,
        healthSimOverride,
        bills,
        todayISO,
      }),
    [cashAccounts, creditCards, healthSimOverride, bills, todayISO]
  )

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback((title: string, message: string, badge = "badge-cyan", onUndo?: () => void) => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, title, message, badge, onUndo }])
  }, [])

  const hasSessionPassword = sessionPassword.length > 0
  const passwordMatches = useCallback((value: string) => value === sessionPassword, [sessionPassword])
  const changePassword = useCallback(
    (current: string, next: string, confirm: string) => {
      const result = validatePasswordChange({
        current,
        next,
        confirm,
        existing: sessionPassword,
      })
      if (!result.ok) {
        toast(result.title, result.message, "badge-amber")
        return false
      }
      setSessionPassword(result.password)
      toast("Password updated", "Preview session only — nothing is stored", "badge-green")
      return true
    },
    [sessionPassword, toast]
  )

  const setPieHiddenIds = useCallback((ids: string[]) => {
    setPieHiddenIdsState(ids)
    persistPieHidden(ids)
  }, [])

  const setTimeframe = useCallback((tf: Timeframe) => {
    setTimeframeState(tf)
    if (tf === "6M") setComboRange("6M")
    else if (tf === "ALL") setComboRange("ALL")
    else setComboRange("YTD")
  }, [])

  const reorderCats = useCallback((fromId: string, toId: string) => {
    setExpenseCategories((prev) => {
      const next = [...prev]
      const from = next.findIndex((cat) => cat.id === fromId)
      const to = next.findIndex((cat) => cat.id === toId)
      if (from < 0 || to < 0 || from === to) return prev
      const [moved] = next.splice(from, 1)
      if (!moved) return prev
      next.splice(to, 0, moved)
      try {
        localStorage.setItem(CAT_ORDER_KEY, JSON.stringify(next.map((cat) => cat.id)))
      } catch {
        // preview-only
      }
      return next
    })
  }, [])

  const toggleHealth = useCallback(() => {
    const currentlyCritical =
      healthSimOverride === "risk" || (healthSimOverride === null && health.isCritical)
    const next = currentlyCritical ? "healthy" : "risk"
    setHealthSimOverride(next)
    toast(
      next === "risk" ? "Critical Status Preview" : "Normal Status Preview",
      next === "risk"
        ? "Aligned across Dashboard, Billing & Top Bar"
        : "All payment & liquidity checks normal",
      next === "risk" ? "badge-red" : "badge-green"
    )
  }, [health.isCritical, healthSimOverride, toast])

  const drillToCategory = useCallback(
    (item: CatDrillItem, month: MonthHistory) => {
      const parts = String(month.key || "2026-11").split("-")
      const year = Number.parseInt(parts[0] ?? "2026", 10) || 2026
      const monthIdx = (Number.parseInt(parts[1] ?? "11", 10) || 11) - 1
      const lastDay = new Date(year, monthIdx + 1, 0).getDate()
      const start = `${month.key}-01`
      const end = `${month.key}-${String(lastDay).padStart(2, "0")}`
      setTxCategory(item.categoryKey)
      setTxFlow("All")
      setTxSearch("")
      setTxDateStart(start)
      setTxDateEnd(end)
      setTxReturnContext(item.name)
      toast(
        `${item.name} · ${month.label}`,
        `Filtered transactions for ${start} to ${end}`,
        item.badge ?? "badge-cyan"
      )
    },
    [toast]
  )

  const resetTxFilters = useCallback(() => {
    setTxRange("ALL")
    setTxFlow("All")
    setTxSearch("")
    setTxCategory("All")
    setTxDateStart("")
    setTxDateEnd("")
    setTxReturnContext(null)
  }, [])

  const resetPageFilters = useCallback(() => {
    setTimeframeState("1Y")
    setComboRange("YTD")
    setShowComboBars(true)
    setShowComboLine(true)
    setPieView("expense")
    setPieShape("donut")
    setPieHoveredId(null)
    setPieSelectedId(null)
    setCatMonthIndex(Math.max(0, catMonthlyHistory.length - 1))
    setExpandedCardIds([])
    setTlFilter("all")
    const today = isoDateParts(todayISO)
    if (today) {
      setCalYear(today.year)
      setCalMonth(today.month - 1)
      setSelectedCalDay(today.day)
    }
    resetTxFilters()
    setIbPerfRange("YTD")
    setIbPosMarket("All")
    setIbPosSearch("")
    setIbCalYear(2026)
    setIbCalMonth(10)
    setIbCalSelectedDay(25)
    setTxModal(null)
    setCardModal(null)
    setTxDrawerId(null)
    setDeleteTxId(null)
    setViewEpoch((epoch) => epoch + 1)
  }, [catMonthlyHistory.length, resetTxFilters, todayISO])

  return {
    loginMode,
    setLoginMode,
    hasSessionPassword,
    passwordMatches,
    changePassword,
    displayName,
    setDisplayName,
    initials,
    todayISO,
    timeframe,
    setTimeframe,
    comboRange,
    setComboRange,
    showComboBars,
    setShowComboBars,
    showComboLine,
    setShowComboLine,
    health,
    toggleHealth,
    pieView,
    setPieView,
    pieShape,
    setPieShape,
    catMonthIndex,
    setCatMonthIndex,
    pieHiddenIds,
    setPieHiddenIds,
    pieHoveredId,
    setPieHoveredId,
    pieSelectedId,
    setPieSelectedId,
    kpiOrder,
    reorderCats,
    creditCards,
    setCreditCards,
    bills,
    setBills,
    transactions,
    setTransactions,
    borrowLoanBalance,
    setBorrowLoanBalance,
    expandedCardIds,
    setExpandedCardIds,
    tlFilter,
    setTlFilter,
    tlRecenter,
    setTlRecenter,
    calYear,
    setCalYear,
    calMonth,
    setCalMonth,
    selectedCalDay,
    setSelectedCalDay,
    txRange,
    setTxRange,
    txFlow,
    setTxFlow,
    txSearch,
    setTxSearch,
    txCategory,
    setTxCategory,
    txDateStart,
    setTxDateStart,
    txDateEnd,
    setTxDateEnd,
    txReturnContext,
    setTxReturnContext,
    ibPerfRange,
    setIbPerfRange,
    ibPosMarket,
    setIbPosMarket,
    ibPosSearch,
    setIbPosSearch,
    ibCalYear,
    setIbCalYear,
    ibCalMonth,
    setIbCalMonth,
    ibCalSelectedDay,
    setIbCalSelectedDay,
    paletteOpen,
    setPaletteOpen,
    toasts,
    toast,
    dismissToast,
    kpis,
    drillToCategory,
    resetTxFilters,
    resetPageFilters,
    viewEpoch,
    txModal,
    setTxModal,
    cardModal,
    setCardModal,
    txDrawerId,
    setTxDrawerId,
    stmtNotice,
    setStmtNotice,
    deleteTxId,
    setDeleteTxId,
    expenseCategories,
    cashAccounts,
    setCashAccounts,
    investmentAccounts,
    monthlySeries,
    catMonthlyHistory,
  }
}

export function OsProvider({ children }: { children: ReactNode }) {
  const value = useOsState()
  return <OsContext.Provider value={value}>{children}</OsContext.Provider>
}

export function useOs() {
  const ctx = useContext(OsContext)
  if (!ctx) throw new Error("useOs must be used within OsProvider")
  return ctx
}
