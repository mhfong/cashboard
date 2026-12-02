import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SetStateAction,
} from "react"
import type { Session, User } from "@supabase/supabase-js"
import {
  BILLS,
  CASH_ACCOUNTS,
  CAT_MONTHLY_HISTORY,
  CREDIT_CARDS,
  DEFAULT_DISPLAY_NAME,
  DEFAULT_KPI_ORDER,
  DEFAULT_PIE_HIDDEN_IDS,
  EXPENSE_CATEGORIES,
  INVESTMENT_ACCOUNTS,
  MONTHLY_SERIES,
  TODAY_ISO,
  TRANSACTIONS,
} from "@/os/dummy.ts"
import { computeInitials } from "@/os/format.ts"
import { parseEntertainmentRemapFile } from "@/os/category-remap.ts"
import { parseCreditCardsCsv } from "@/os/credit-cards-import.ts"
import { chartsFromTransactions, parseLedgerCsv } from "@/os/ledger-import.ts"
import { applyPreviewBalancesOverlay, markPostStatementCardExpenses } from "@/os/preview-balances.ts"
import { getSupabase, hongKongTodayIso, isSupabaseConfigured } from "@/os/supabase.ts"
import {
  borrowLoanFrom,
  cashAccountsFrom,
  investmentAccountsFrom,
  prepareCreditAccounts,
  withBorrowLoan,
  withCashBalances,
} from "@/os/supabase-map.ts"
import { loadLedger, persistAccounts, persistCreditCards, persistTransactions } from "@/os/supabase-sync.ts"
import {
  computeKpis,
  evaluateFinancialHealth,
  validatePasswordChange,
} from "@/os/logic.ts"
import type { LedgerSnapshot } from "@/os/supabase-sync.ts"
import type {
  Bill,
  CardDraft,
  CatDrillItem,
  ComboRange,
  CreditCard,
  ExpenseCategory,
  LedgerAccount,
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
    const raw = localStorage.getItem(PIE_HIDDEN_KEY)
    if (raw == null) return [...DEFAULT_PIE_HIDDEN_IDS]
    const saved = JSON.parse(raw) as unknown
    if (!Array.isArray(saved)) return [...DEFAULT_PIE_HIDDEN_IDS]
    return saved.filter((id): id is string => typeof id === "string")
  } catch {
    return [...DEFAULT_PIE_HIDDEN_IDS]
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

function displayNameFromUser(user: User): string {
  const meta = user.user_metadata as { display_name?: string; full_name?: string } | undefined
  const named = String(meta?.display_name || meta?.full_name || "").trim()
  if (named) return named
  const raw = String(user.email ?? "").split("@")[0]?.replace(/[._-]+/g, " ").trim()
  if (raw) return raw.replace(/\b\w/g, (ch) => ch.toUpperCase())
  return DEFAULT_DISPLAY_NAME
}

type OsContextValue = ReturnType<typeof useOsState>

const OsContext = createContext<OsContextValue | null>(null)

function useOsState() {
  const supabaseEnabled = isSupabaseConfigured()
  const useSampleData = !supabaseEnabled && (!import.meta.env.DEV || import.meta.env.MODE === "test")
  const [loginMode, setLoginMode] = useState<LoginMode>("dev")
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(!supabaseEnabled)
  const [ledgerReady, setLedgerReady] = useState(!supabaseEnabled)
  const [ledgerRefreshing, setLedgerRefreshing] = useState(false)
  const [sessionPassword, setSessionPassword] = useState("")
  const [displayName, setDisplayName] = useState(DEFAULT_DISPLAY_NAME)
  const [timeframe, setTimeframeState] = useState<Timeframe>(useSampleData ? "1Y" : "ALL")
  const [comboRange, setComboRange] = useState<ComboRange>(useSampleData ? "YTD" : "ALL")
  const [cashAccounts, setCashAccountsState] = useState(() =>
    useSampleData ? CASH_ACCOUNTS.map((a) => ({ ...a })) : []
  )
  const [investmentAccounts, setInvestmentAccountsState] = useState(() =>
    useSampleData ? INVESTMENT_ACCOUNTS.map((a) => ({ ...a })) : []
  )
  const [expenseCategories, setExpenseCategories] = useState(() =>
    useSampleData
      ? readCatOrder()
      : EXPENSE_CATEGORIES.map((cat) => ({ ...cat, spent: 0, baseSpent: 0, monthlyAvg: 0 }))
  )
  const [showComboBars, setShowComboBars] = useState(true)
  const [showComboLine, setShowComboLine] = useState(true)
  const [healthSimOverride, setHealthSimOverride] = useState<HealthOverride>(null)
  const [pieView, setPieView] = useState<PieView>("expense")
  const [pieShape, setPieShape] = useState<PieShape>("donut")
  const [catMonthIndex, setCatMonthIndex] = useState(useSampleData ? 5 : 0)
  const [pieHiddenIds, setPieHiddenIdsState] = useState<string[]>(readPieHiddenIds)
  const [pieHoveredId, setPieHoveredId] = useState<string | null>(null)
  const [pieSelectedId, setPieSelectedId] = useState<string | null>(null)
  const [kpiOrder] = useState<KpiId[]>(readKpiOrder)
  const [creditCards, setCreditCardsState] = useState<CreditCard[]>(
    useSampleData ? CREDIT_CARDS.map((card) => ({ ...card })) : []
  )
  const [bills, setBillsState] = useState<Bill[]>(() =>
    useSampleData ? BILLS.map((bill) => ({ ...bill })) : []
  )
  const [transactions, setTransactionsState] = useState<Transaction[]>(
    useSampleData ? TRANSACTIONS.map((tx) => ({ ...tx })) : []
  )
  const [monthlySeries, setMonthlySeries] = useState<MonthlyPoint[]>(() =>
    useSampleData ? MONTHLY_SERIES.map((point) => ({ ...point })) : []
  )
  const [catMonthlyHistory, setCatMonthlyHistory] = useState<MonthHistory[]>(() =>
    useSampleData ? CAT_MONTHLY_HISTORY.map((month) => ({ ...month, spentById: { ...month.spentById } })) : []
  )
  const [borrowLoanBalance, setBorrowLoanBalanceState] = useState(useSampleData ? 10000 : 0)
  const [expandedCardIds, setExpandedCardIds] = useState<string[]>([])
  const [tlFilter, setTlFilter] = useState<"all" | "due" | "borrow">("all")
  const [tlRecenter, setTlRecenter] = useState(0)
  const seedToday = useSampleData ? TODAY_ISO : hongKongTodayIso()
  const seedCal = isoDateParts(seedToday)
  const [calYear, setCalYear] = useState(seedCal?.year ?? 2026)
  const [calMonth, setCalMonth] = useState(seedCal ? seedCal.month - 1 : 10)
  const [selectedCalDay, setSelectedCalDay] = useState(seedCal?.day ?? 23)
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
  const [todayISO, setTodayISO] = useState(seedToday)
  const [viewEpoch, setViewEpoch] = useState(0)
  const persistReady = useRef(false)
  const ledgerReadyRef = useRef(!supabaseEnabled)
  const refreshingRef = useRef(false)
  const userIdRef = useRef<string | null>(null)
  const accountsRef = useRef<LedgerAccount[]>([])
  const persistedAccounts = useRef<LedgerAccount[]>([])
  const ledgerQueue = useRef(Promise.resolve())
  const writeGen = useRef(0)
  const mountedRef = useRef(true)

  const initials = computeInitials(displayName)
  const toast = useCallback((title: string, message: string, badge = "badge-cyan", onUndo?: () => void) => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, title, message, badge, onUndo }])
  }, [])

  const applySnapshot = useCallback((ledger: LedgerSnapshot) => {
    accountsRef.current = ledger.accounts
    persistedAccounts.current = ledger.accounts.map((account) => ({ ...account }))
    setCashAccountsState(cashAccountsFrom(ledger.accounts))
    setInvestmentAccountsState(investmentAccountsFrom(ledger.accounts))
    setBorrowLoanBalanceState(borrowLoanFrom(ledger.accounts))
    setBillsState([])
    setTransactionsState(ledger.transactions)
    setCreditCardsState(ledger.creditCards)
    const charts = chartsFromTransactions(ledger.transactions)
    setMonthlySeries(charts.monthlySeries)
    setCatMonthlyHistory(charts.catHistory)
    setExpenseCategories(charts.categories)
    setCatMonthIndex(Math.max(0, charts.catHistory.length - 1))
  }, [])

  const enqueue = useCallback((work: () => Promise<void>) => {
    const gen = writeGen.current
    ledgerQueue.current = ledgerQueue.current.then(async () => {
      if (writeGen.current !== gen) return
      try {
        await work()
      } catch {
        writeGen.current += 1
        toast("Save failed", "Could not save to your ledger. Try again.", "badge-amber")
        const userId = userIdRef.current
        if (!userId || !mountedRef.current) return
        persistReady.current = false
        ledgerReadyRef.current = false
        setLedgerReady(false)
        try {
          const ledger = await loadLedger(userId)
          if (!mountedRef.current || writeGen.current !== gen + 1) return
          applySnapshot(ledger)
          persistReady.current = true
          ledgerReadyRef.current = true
          setLedgerReady(true)
        } catch {
          if (!mountedRef.current) return
          persistReady.current = false
          ledgerReadyRef.current = false
          setLedgerReady(false)
          toast("Couldn't load ledger", "Editing is paused until the ledger loads.", "badge-amber")
        }
      }
    })
  }, [applySnapshot, toast])

  const flushAccounts = useCallback(async (userId: string) => {
    const next = accountsRef.current
    const prev = persistedAccounts.current
    await persistAccounts(userId, prev, next)
    persistedAccounts.current = next.map((account) => ({ ...account }))
  }, [])

  const setTransactions = useCallback((updater: SetStateAction<Transaction[]>) => {
    const box: { job: { userId: string; prev: Transaction[]; next: Transaction[] } | null } = { job: null }
    setTransactionsState((prev) => {
      if (supabaseEnabled && !ledgerReadyRef.current) return prev
      const next = typeof updater === "function" ? updater(prev) : updater
      if (next === prev) return prev
      const userId = userIdRef.current
      if (persistReady.current && userId) box.job = { userId, prev, next }
      return next
    })
    const saved = box.job
    if (!saved) return
    enqueue(async () => {
      await persistTransactions(saved.userId, saved.prev, saved.next, accountsRef.current)
    })
  }, [enqueue, supabaseEnabled])

  const setCreditCards = useCallback((updater: SetStateAction<CreditCard[]>) => {
    const box: { job: { userId: string; prev: CreditCard[]; next: CreditCard[]; accounts: LedgerAccount[] } | null } = { job: null }
    setCreditCardsState((prev) => {
      if (supabaseEnabled && !ledgerReadyRef.current) return prev
      const next = typeof updater === "function" ? updater(prev) : updater
      if (next === prev) return prev
      const userId = userIdRef.current
      if (persistReady.current && userId) {
        const prepared = prepareCreditAccounts(next, accountsRef.current)
        box.job = { userId, prev, next: prepared.cards, accounts: prepared.accounts }
        return prepared.cards
      }
      return next
    })
    const saved = box.job
    if (!saved) return
    accountsRef.current = saved.accounts
    enqueue(async () => {
      await flushAccounts(saved.userId)
      await persistCreditCards(saved.userId, saved.prev, saved.next, accountsRef.current)
    })
  }, [enqueue, flushAccounts, supabaseEnabled])

  const setCashAccounts = useCallback((updater: SetStateAction<typeof cashAccounts>) => {
    const box: { job: { userId: string; accounts: LedgerAccount[] } | null } = { job: null }
    setCashAccountsState((prev) => {
      if (supabaseEnabled && !ledgerReadyRef.current) return prev
      const next = typeof updater === "function" ? updater(prev) : updater
      if (next === prev) return prev
      const userId = userIdRef.current
      if (persistReady.current && userId) box.job = { userId, accounts: withCashBalances(accountsRef.current, next) }
      return next
    })
    const saved = box.job
    if (!saved) return
    accountsRef.current = saved.accounts
    enqueue(() => flushAccounts(saved.userId))
  }, [enqueue, flushAccounts, supabaseEnabled])

  const setBorrowLoanBalance = useCallback((updater: SetStateAction<number>) => {
    const box: { job: { userId: string; accounts: LedgerAccount[] } | null } = { job: null }
    setBorrowLoanBalanceState((prev) => {
      if (supabaseEnabled && !ledgerReadyRef.current) return prev
      const next = typeof updater === "function" ? updater(prev) : updater
      if (next === prev) return prev
      const userId = userIdRef.current
      if (persistReady.current && userId) box.job = { userId, accounts: withBorrowLoan(accountsRef.current, next) }
      return next
    })
    const saved = box.job
    if (!saved) return
    accountsRef.current = saved.accounts
    enqueue(() => flushAccounts(saved.userId))
  }, [enqueue, flushAccounts, supabaseEnabled])

  const setBills = useCallback((updater: SetStateAction<Bill[]>) => {
    if (supabaseEnabled) {
      setBillsState([])
      return
    }
    setBillsState(updater)
  }, [supabaseEnabled])

  const ensureEditable = useCallback(() => {
    if (!supabaseEnabled || ledgerReadyRef.current) return true
    toast("Ledger unavailable", "Editing is paused until the ledger loads.", "badge-amber")
    return false
  }, [supabaseEnabled, toast])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    const supabase = getSupabase()
    if (!supabase) return
    let cancelled = false
    let loadedFor: string | null = null
    const applySession = async (event: string, nextSession: Session | null) => {
      if (cancelled) return
      if (event === "TOKEN_REFRESHED") {
        setSession(nextSession)
        return
      }
      setSession(nextSession)
      const userId = nextSession?.user.id ?? null
      userIdRef.current = userId
      persistReady.current = false
      ledgerReadyRef.current = false
      setLedgerReady(false)
      if (!nextSession) {
        loadedFor = null
        accountsRef.current = []
        persistedAccounts.current = []
        setTransactionsState([])
        setCreditCardsState([])
        setCashAccountsState([])
        setInvestmentAccountsState([])
        setBorrowLoanBalanceState(0)
        setBillsState([])
        setAuthReady(true)
        return
      }
      setDisplayName(displayNameFromUser(nextSession.user))
      if (loadedFor === userId) {
        persistReady.current = true
        ledgerReadyRef.current = true
        setLedgerReady(true)
        setAuthReady(true)
        return
      }
      try {
        const ledger = await loadLedger(nextSession.user.id)
        if (cancelled) return
        loadedFor = userId
        applySnapshot(ledger)
        const today = hongKongTodayIso()
        setTodayISO(today)
        const parts = isoDateParts(today)
        if (parts) {
          setCalYear(parts.year)
          setCalMonth(parts.month - 1)
          setSelectedCalDay(parts.day)
        }
        persistReady.current = true
        ledgerReadyRef.current = true
        setLedgerReady(true)
      } catch {
        if (!cancelled) {
          ledgerReadyRef.current = false
          persistReady.current = false
          setLedgerReady(false)
          toast("Couldn't load ledger", "Editing is paused until the ledger loads.", "badge-amber")
        }
      } finally {
        if (!cancelled) setAuthReady(true)
      }
    }
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      void applySession(event, nextSession)
    })
    void supabase.auth.getSession().then(({ data: sessionData }) => {
      void applySession("INITIAL_SESSION", sessionData.session)
    })
    return () => {
      cancelled = true
      data.subscription.unsubscribe()
    }
  }, [applySnapshot, toast])

  const hydrateFromLocalFiles = useCallback(async () => {
    const [csvResponse, remapResponse, balancesResponse, cardsResponse] = await Promise.all([
      fetch("/__local/transactions.csv"),
      fetch("/__local/category-remap.json").catch(() => null),
      fetch("/__local/balances.json").catch(() => null),
      fetch("/__local/credit-cards.csv").catch(() => null),
    ])
    let overlaidCards: CreditCard[] = []
    if (cardsResponse?.ok) {
      try {
        overlaidCards = parseCreditCardsCsv(await cardsResponse.text())
      } catch {
        overlaidCards = []
      }
    }
    if (balancesResponse?.ok) {
      try {
        const overlay = applyPreviewBalancesOverlay(
          [],
          overlaidCards,
          await balancesResponse.json()
        )
        if (!mountedRef.current) return false
        overlaidCards = overlay.creditCards
        setCashAccounts(overlay.cashAccounts)
        if (overlay.previewTodayISO) {
          setTodayISO(overlay.previewTodayISO)
          const parts = isoDateParts(overlay.previewTodayISO)
          if (parts) {
            setCalYear(parts.year)
            setCalMonth(parts.month - 1)
            setSelectedCalDay(parts.day)
          }
        }
      } catch {
        // Keep cards parsed from the CSV when the JSON overlay is absent or invalid.
      }
    }
    if (!mountedRef.current) return false
    if (overlaidCards.length) setCreditCards(overlaidCards)
    if (!csvResponse.ok) return overlaidCards.length > 0
    let remap = {}
    if (remapResponse?.ok) {
      try {
        remap = parseEntertainmentRemapFile(await remapResponse.json())
      } catch {
        remap = {}
      }
    }
    const parsed = parseLedgerCsv(await csvResponse.text(), remap)
    if (!mountedRef.current) return false
    if (!parsed.transactions.length) return overlaidCards.length > 0
    const nextTransactions = (overlaidCards.length
      ? markPostStatementCardExpenses(parsed.transactions, overlaidCards)
      : parsed.transactions
    ).slice()
    nextTransactions.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    setTransactions(nextTransactions)
    setMonthlySeries(parsed.monthlySeries)
    setCatMonthlyHistory(parsed.catHistory)
    setExpenseCategories(parsed.categories)
    setCatMonthIndex(Math.max(0, parsed.catHistory.length - 1))
    setTimeframeState("ALL")
    setComboRange("ALL")
    const latest = isoDateParts(nextTransactions[0]?.date ?? "")
    if (latest) {
      setCalYear(latest.year)
      setCalMonth(latest.month - 1)
      setSelectedCalDay(latest.day)
    }
    return true
  }, [setCashAccounts, setCreditCards, setTransactions])

  useEffect(() => {
    if (supabaseEnabled) return
    if (!import.meta.env.DEV || import.meta.env.MODE === "test") return
    let cancelled = false
    void (async () => {
      try {
        await hydrateFromLocalFiles()
      } catch {
        if (cancelled) return
        // Local overlay is optional; stay empty when the gitignored file is absent.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [hydrateFromLocalFiles, supabaseEnabled])

  const applySampleLedger = useCallback(() => {
    setCashAccountsState(CASH_ACCOUNTS.map((account) => ({ ...account })))
    setInvestmentAccountsState(INVESTMENT_ACCOUNTS.map((account) => ({ ...account })))
    setCreditCardsState(CREDIT_CARDS.map((card) => ({ ...card })))
    setBillsState(BILLS.map((bill) => ({ ...bill })))
    setTransactionsState(TRANSACTIONS.map((tx) => ({ ...tx })))
    setMonthlySeries(MONTHLY_SERIES.map((point) => ({ ...point })))
    setCatMonthlyHistory(
      CAT_MONTHLY_HISTORY.map((month) => ({ ...month, spentById: { ...month.spentById } }))
    )
    setExpenseCategories(readCatOrder())
    setBorrowLoanBalanceState(10000)
    setCatMonthIndex(Math.max(0, CAT_MONTHLY_HISTORY.length - 1))
  }, [])

  const refreshLedger = useCallback(async () => {
    if (refreshingRef.current) return
    refreshingRef.current = true
    setLedgerRefreshing(true)
    try {
      if (supabaseEnabled) {
        const userId = userIdRef.current
        if (!userId) {
          toast("Not signed in", "Sign in to sync from your ledger.", "badge-amber")
          return
        }
        await ledgerQueue.current
        persistReady.current = false
        await ledgerQueue.current
        if (!mountedRef.current) return
        const ledger = await loadLedger(userId)
        if (!mountedRef.current) return
        applySnapshot(ledger)
        const today = hongKongTodayIso()
        setTodayISO(today)
        const parts = isoDateParts(today)
        if (parts) {
          setCalYear(parts.year)
          setCalMonth(parts.month - 1)
          setSelectedCalDay(parts.day)
        }
        persistReady.current = true
        ledgerReadyRef.current = true
        setLedgerReady(true)
        toast("Ledger refreshed", "Synced the latest records from your database.", "badge-green")
        return
      }
      if (!useSampleData) {
        const loaded = await hydrateFromLocalFiles()
        if (!mountedRef.current) return
        if (!loaded) {
          toast("Couldn't refresh data", "Local ledger files were not found.", "badge-amber")
          return
        }
        toast("Data refreshed", "Reloaded local ledger files.", "badge-cyan")
        return
      }
      applySampleLedger()
      toast("Sample data refreshed", "No database is connected in this session.", "badge-cyan")
    } catch {
      if (!mountedRef.current) return
      if (supabaseEnabled) {
        persistReady.current = false
        ledgerReadyRef.current = false
        setLedgerReady(false)
        toast("Couldn't load ledger", "Editing is paused until the ledger loads.", "badge-amber")
      } else {
        toast("Couldn't refresh data", "Try again.", "badge-amber")
      }
    } finally {
      refreshingRef.current = false
      if (mountedRef.current) setLedgerRefreshing(false)
    }
  }, [
    applySampleLedger,
    applySnapshot,
    hydrateFromLocalFiles,
    supabaseEnabled,
    toast,
    useSampleData,
  ])

  const liveCharts = useMemo(
    () => (useSampleData ? null : chartsFromTransactions(transactions)),
    [transactions, useSampleData]
  )
  const monthlySeriesView = liveCharts?.monthlySeries ?? monthlySeries
  const catMonthlyHistoryView = liveCharts?.catHistory ?? catMonthlyHistory
  const expenseCategoriesView = liveCharts?.categories ?? expenseCategories

  const kpis = useMemo(
    () =>
      computeKpis(
        cashAccounts,
        investmentAccounts,
        creditCards,
        monthlySeriesView,
        borrowLoanBalance,
        useSampleData ? 2000 : 0
      ),
    [borrowLoanBalance, cashAccounts, creditCards, investmentAccounts, monthlySeriesView, useSampleData]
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

  const signIn = useCallback(async (email: string, password: string) => {
    const supabase = getSupabase()
    if (!supabase) return { ok: true as const }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return { ok: false as const, message: "Email or password is incorrect" }
    return { ok: true as const }
  }, [])

  const signOut = useCallback(async () => {
    persistReady.current = false
    userIdRef.current = null
    const supabase = getSupabase()
    if (supabase) await supabase.auth.signOut()
    setSession(null)
  }, [])

  const updateAccountPassword = useCallback(
    async (next: string, confirm: string) => {
      const supabase = getSupabase()
      if (!supabase) return false
      const result = validatePasswordChange({
        current: "",
        next,
        confirm,
        existing: "",
      })
      if (!result.ok) {
        toast(result.title, result.message, "badge-amber")
        return false
      }
      const { error } = await supabase.auth.updateUser({ password: result.password })
      if (error) {
        toast("Password not updated", "Try a longer password and try again.", "badge-amber")
        return false
      }
      toast("Password updated", "Your account password was changed.", "badge-green")
      return true
    },
    [toast]
  )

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
    setCatMonthIndex(Math.max(0, catMonthlyHistoryView.length - 1))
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
  }, [catMonthlyHistoryView.length, resetTxFilters, todayISO])

  return {
    supabaseEnabled,
    useSampleData,
    authReady,
    ledgerReady,
    ledgerRefreshing,
    refreshLedger,
    ensureEditable,
    session,
    signIn,
    signOut,
    updateAccountPassword,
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
    expenseCategories: expenseCategoriesView,
    cashAccounts,
    setCashAccounts,
    investmentAccounts,
    monthlySeries: monthlySeriesView,
    catMonthlyHistory: catMonthlyHistoryView,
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
