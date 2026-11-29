import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import {
  BILLS,
  CASH_ACCOUNTS,
  CREDIT_CARDS,
  DEFAULT_DISPLAY_NAME,
  DEFAULT_GUARDRAILS,
  DEFAULT_KPI_ORDER,
  DEFAULT_THRESHOLDS,
  EXPENSE_CATEGORIES,
  INVESTMENT_ACCOUNTS,
  MONTHLY_SERIES,
  TODAY_ISO,
  TRANSACTIONS,
} from "@/os/dummy.ts"
import { computeInitials } from "@/os/format.ts"
import {
  billingDueCount,
  computeKpis,
  evaluateFinancialHealth,
} from "@/os/logic.ts"
import type {
  Bill,
  CardDraft,
  CatDrillItem,
  ComboRange,
  CreditCard,
  ExpenseCategory,
  Guardrail,
  HealthOverride,
  IbMarket,
  IbPerfRange,
  KpiId,
  LoginMode,
  MonthHistory,
  PieShape,
  PieView,
  Thresholds,
  Timeframe,
  Toast,
  Transaction,
  TxDraft,
  TxFlow,
  TxRange,
} from "@/os/types.ts"

const LOCK_KEY = "cashboard_layout_locked_v1"
const KPI_ORDER_KEY = "cashboard_kpi_order_v1"
const CAT_ORDER_KEY = "cashboard_cat_order_v1"

function readLayoutLocked(): boolean {
  try {
    return localStorage.getItem(LOCK_KEY) !== "false"
  } catch {
    return true
  }
}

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

type OsContextValue = ReturnType<typeof useOsState>

const OsContext = createContext<OsContextValue | null>(null)

function useOsState() {
  const [loginMode, setLoginMode] = useState<LoginMode>("dev")
  const [displayName, setDisplayName] = useState(DEFAULT_DISPLAY_NAME)
  const [layoutLocked, setLayoutLocked] = useState(readLayoutLocked)
  const [timeframe, setTimeframeState] = useState<Timeframe>("1Y")
  const [comboRange, setComboRange] = useState<ComboRange>("YTD")
  const [cashAccounts, setCashAccounts] = useState(() => CASH_ACCOUNTS.map((a) => ({ ...a })))
  const [investmentAccounts, setInvestmentAccounts] = useState(() =>
    INVESTMENT_ACCOUNTS.map((a) => ({ ...a }))
  )
  const [expenseCategories, setExpenseCategories] = useState(readCatOrder)
  const [showComboBars, setShowComboBars] = useState(true)
  const [showComboLine, setShowComboLine] = useState(true)
  const [healthSimOverride, setHealthSimOverride] = useState<HealthOverride>(null)
  const [pieView, setPieView] = useState<PieView>("expense")
  const [pieShape, setPieShape] = useState<PieShape>("donut")
  const [catMonthIndex, setCatMonthIndex] = useState(5)
  const [pieHiddenIds, setPieHiddenIds] = useState<string[]>([])
  const [pieHoveredId, setPieHoveredId] = useState<string | null>(null)
  const [pieSelectedId, setPieSelectedId] = useState<string | null>(null)
  const [kpiOrder, setKpiOrder] = useState<KpiId[]>(readKpiOrder)
  const [thresholds, setThresholds] = useState<Thresholds>({ ...DEFAULT_THRESHOLDS })
  const [guardrails, setGuardrails] = useState<Guardrail[]>(
    DEFAULT_GUARDRAILS.map((item) => ({ ...item }))
  )
  const [creditCards, setCreditCards] = useState<CreditCard[]>(
    CREDIT_CARDS.map((card) => ({ ...card }))
  )
  const [bills, setBills] = useState<Bill[]>(BILLS.map((bill) => ({ ...bill })))
  const [transactions, setTransactions] = useState<Transaction[]>(
    TRANSACTIONS.map((tx) => ({ ...tx }))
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
  const [notifyEmail, setNotifyEmail] = useState(true)
  const [notifyStatement, setNotifyStatement] = useState(true)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [initKey, setInitKey] = useState(0)
  const [txModal, setTxModal] = useState<TxDraft | null>(null)
  const [cardModal, setCardModal] = useState<CardDraft | null>(null)
  const [txDrawerId, setTxDrawerId] = useState<string | null>(null)
  const [stmtNotice, setStmtNotice] = useState(false)
  const [deleteTxId, setDeleteTxId] = useState<string | null>(null)

  const todayISO = TODAY_ISO
  const initials = computeInitials(displayName)
  const kpis = useMemo(
    () =>
      computeKpis(
        cashAccounts,
        investmentAccounts,
        creditCards,
        MONTHLY_SERIES,
        borrowLoanBalance
      ),
    [cashAccounts, investmentAccounts, creditCards, borrowLoanBalance]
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
  const dueCount = billingDueCount(bills, creditCards)

  const toastTimers = useRef(new Map<number, number>())

  const dismissToast = useCallback((id: number) => {
    const timer = toastTimers.current.get(id)
    if (timer) {
      window.clearTimeout(timer)
      toastTimers.current.delete(id)
    }
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback((title: string, message: string, badge = "badge-cyan", onUndo?: () => void) => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, title, message, badge, onUndo }])
    const timer = window.setTimeout(() => {
      toastTimers.current.delete(id)
      setToasts((prev) => prev.filter((item) => item.id !== id))
    }, 5000)
    toastTimers.current.set(id, timer)
  }, [])

  const toggleLayoutLock = useCallback(() => {
    setLayoutLocked((prev) => {
      const next = !prev
      try {
        localStorage.setItem(LOCK_KEY, String(next))
      } catch {
        // preview-only
      }
      toast(
        next ? "Layout Locked" : "Layout Unlocked",
        next
          ? "KPI & category card dragging disabled"
          : "Drag KPI or category cards to reorder",
        next ? "badge-amber" : "badge-green"
      )
      return next
    })
  }, [toast])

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

  const reorderKpis = useCallback((fromId: KpiId, toId: KpiId) => {
    setKpiOrder((prev) => {
      const next = [...prev]
      const from = next.indexOf(fromId)
      const to = next.indexOf(toId)
      if (from < 0 || to < 0 || from === to) return prev
      const [moved] = next.splice(from, 1)
      if (!moved) return prev
      next.splice(to, 0, moved)
      try {
        localStorage.setItem(KPI_ORDER_KEY, JSON.stringify(next))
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

  const replayInit = useCallback(() => {
    setInitKey((key) => key + 1)
    toast("Replay Init", "Replaying entrance animations", "badge-purple")
  }, [toast])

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

  return {
    loginMode,
    setLoginMode,
    displayName,
    setDisplayName,
    initials,
    todayISO,
    layoutLocked,
    toggleLayoutLock,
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
    setHealthSimOverride,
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
    reorderKpis,
    reorderCats,
    thresholds,
    setThresholds,
    guardrails,
    setGuardrails,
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
    notifyEmail,
    setNotifyEmail,
    notifyStatement,
    setNotifyStatement,
    paletteOpen,
    setPaletteOpen,
    toasts,
    toast,
    dismissToast,
    initKey,
    replayInit,
    kpis,
    dueCount,
    drillToCategory,
    resetTxFilters,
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
    setInvestmentAccounts,
    monthlySeries: MONTHLY_SERIES,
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
