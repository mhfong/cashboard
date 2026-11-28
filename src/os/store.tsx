import {
  createContext,
  useCallback,
  useContext,
  useMemo,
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
  ComboRange,
  CreditCard,
  Guardrail,
  HealthOverride,
  IbMarket,
  IbPerfRange,
  KpiId,
  LoginMode,
  Milestone,
  PieDirection,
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

type OsContextValue = ReturnType<typeof useOsState>

const OsContext = createContext<OsContextValue | null>(null)

function useOsState() {
  const [loginMode, setLoginMode] = useState<LoginMode>("dev")
  const [displayName, setDisplayName] = useState(DEFAULT_DISPLAY_NAME)
  const [layoutLocked, setLayoutLocked] = useState(readLayoutLocked)
  const [timeframe, setTimeframe] = useState<Timeframe>("1Y")
  const [comboRange, setComboRange] = useState<ComboRange>("YTD")
  const [showComboBars, setShowComboBars] = useState(true)
  const [showComboLine, setShowComboLine] = useState(true)
  const [healthSimOverride, setHealthSimOverride] = useState<HealthOverride>(null)
  const [pieView, setPieView] = useState<PieView>("expense")
  const [pieShape, setPieShape] = useState<PieShape>("donut")
  const [pieDirection, setPieDirection] = useState<PieDirection>("cw")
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
  const [tlOffset, setTlOffset] = useState(0)
  const [calYear, setCalYear] = useState(2026)
  const [calMonth, setCalMonth] = useState(10)
  const [selectedCalDay, setSelectedCalDay] = useState(23)
  const [milestones, setMilestones] = useState<Milestone[]>([])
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
        CASH_ACCOUNTS,
        INVESTMENT_ACCOUNTS,
        creditCards,
        MONTHLY_SERIES,
        borrowLoanBalance
      ),
    [creditCards, borrowLoanBalance]
  )
  const health = useMemo(
    () =>
      evaluateFinancialHealth({
        cashAccounts: CASH_ACCOUNTS,
        creditCards,
        monthlySeries: MONTHLY_SERIES,
        guardrails,
        thresholds,
        healthSimOverride,
        bills,
      }),
    [creditCards, guardrails, thresholds, healthSimOverride, bills]
  )
  const dueCount = billingDueCount(bills, creditCards)

  const toast = useCallback((title: string, message: string, badge = "badge-cyan") => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, title, message, badge }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id))
    }, 2800)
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
    setHealthSimOverride((prev) => {
      const currentlyRisk =
        prev === "risk" || (prev === null && health.isAtRisk)
      return currentlyRisk ? "healthy" : "risk"
    })
  }, [health.isAtRisk])

  const replayInit = useCallback(() => {
    setInitKey((key) => key + 1)
    toast("Replay Init", "Replaying entrance animations", "badge-purple")
  }, [toast])

  const drillToCategory = useCallback((category: string) => {
    setTxCategory(category)
    setTxReturnContext(category)
    setTxRange("ALL")
    setTxSearch("")
  }, [])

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
    pieView,
    setPieView,
    pieShape,
    setPieShape,
    pieDirection,
    setPieDirection,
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
    tlOffset,
    setTlOffset,
    calYear,
    setCalYear,
    calMonth,
    setCalMonth,
    selectedCalDay,
    setSelectedCalDay,
    milestones,
    setMilestones,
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
    expenseCategories: EXPENSE_CATEGORIES,
    cashAccounts: CASH_ACCOUNTS,
    investmentAccounts: INVESTMENT_ACCOUNTS,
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
