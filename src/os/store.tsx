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
  DEFAULT_BUDGET_PLAN,
  DEFAULT_DISPLAY_NAME,
  DEFAULT_KPI_ORDER,
  EXPENSE_CATEGORIES,
  INVESTMENT_ACCOUNTS,
  MONTHLY_SERIES,
  TODAY_ISO,
  TRANSACTIONS,
} from "@/os/dummy.ts"
import { computeInitials, setAmountsHidden } from "@/os/format.ts"
import { parseEntertainmentRemapFile } from "@/os/category-remap.ts"
import { chartsFromTransactions, parseLedgerCsv } from "@/os/ledger-import.ts"
import { reconcilePaidCardCycles } from "@/os/logic.ts"
import { applyCardDeltaForTxIds, applyTransactionBalanceDelta } from "@/os/balance-delta.ts"
import {
  applyCashPoolDeltas,
  applyDummyCashPoolTransactionDelta,
  applyLedgerCashPoolDeltas,
  DEFAULT_OCTOPUS_AUTO_ADD_AMOUNT,
  ensureCashPoolLedgerAccounts,
  ensureCashPools,
  negateCashDeltas,
  roundCents,
  setCashPoolBalance,
  type CashPoolDeltas,
} from "@/os/cash-pools.ts"
import { applyPreviewBalancesOverlay, markPostStatementCardExpenses } from "@/os/preview-balances.ts"
import {
  nextRedoEntry,
  nextUndoEntry,
  pushActionHistory,
  type ActionHistoryEntry,
  type LedgerUndoAction,
} from "@/os/action-history.ts"
import { getSupabase, hongKongTodayIso, isSupabaseConfigured, newRecordId } from "@/os/supabase.ts"
import {
  cashAccountsFrom,
  investmentAccountsFrom,
  prepareCreditAccounts,
  withCashBalances,
} from "@/os/supabase-map.ts"
import {
  buildProjectionSummary,
  createEmptyBudgetPlan,
  normalizeBudgetPlan,
} from "@/os/budget-plan.ts"
import {
  deleteActionHistoryIds,
  fetchActionHistory,
  fetchPendingInbox,
  fetchRemoteUserPreferences,
  insertActionHistory,
  loadLedger,
  normalizeRegularExpenses,
  parseBudgetPlanMeta,
  parseDismissedPendingKeysMeta,
  parseHideAmountsMeta,
  parseOctopusConfigMeta,
  parseRegularExpensesMeta,
  persistAccounts,
  persistCreditCards,
  persistRemoteBudgetPlan,
  persistRemoteDismissedPendingKeys,
  persistRemoteHideAmounts,
  persistRemoteOctopusConfig,
  persistRemoteRegularExpenses,
  persistTransactions,
  updateActionHistoryStatus,
  updatePendingInboxStatus,
} from "@/os/supabase-sync.ts"
import {
  computeKpis,
  evaluateFinancialHealth,
  validatePasswordChange,
} from "@/os/logic.ts"
import {
  computePendingConfirmations,
  pruneDismissedPendingKeys,
  readDismissedPendingKeys,
  remotePendingIdFromKey,
  writeDismissedPendingKeys,
  type PendingConfirmation,
} from "@/os/pending-confirmations.ts"
import type { LedgerSnapshot } from "@/os/supabase-sync.ts"
import type {
  Bill,
  BudgetPlan,
  CardDraft,
  CatDrillItem,
  ComboRange,
  CreditCard,
  ExpenseCategory,
  LedgerAccount,
  IbMarket,
  IbPerfRange,
  KpiId,
  LoginMode,
  MonthlyPoint,
  MonthHistory,
  OctopusPoolConfig,
  PieShape,
  PieView,
  RegularExpense,
  Toast,
  Transaction,
  TxDraft,
  TxFlow,
  TxRange,
  TxStatusFilter,
} from "@/os/types.ts"

const KPI_ORDER_KEY = "cashboard_kpi_order_v1"
const CAT_ORDER_KEY = "cashboard_cat_order_v1"
const HIDE_AMOUNTS_PREFIX = "cashboard_hide_amounts_v1"
const OCTOPUS_CONFIG_PREFIX = "cashboard_octopus_config_v1"
const REGULAR_EXPENSES_PREFIX = "cashboard_regular_expenses_v1"
const BUDGET_PLAN_PREFIX = "cashboard_budget_plan_v1"

function readBudgetPlan(scope: string, fallback: BudgetPlan): BudgetPlan {
  try {
    const raw = localStorage.getItem(`${BUDGET_PLAN_PREFIX}:${scope || "local"}`)
    if (!raw) return fallback
    return normalizeBudgetPlan(JSON.parse(raw))
  } catch {
    return fallback
  }
}

function writeBudgetPlan(scope: string, plan: BudgetPlan): void {
  try {
    localStorage.setItem(`${BUDGET_PLAN_PREFIX}:${scope || "local"}`, JSON.stringify(plan))
  } catch {
    // ignore storage errors
  }
}

function readRegularExpenses(scope: string): RegularExpense[] {
  try {
    const raw = localStorage.getItem(`${REGULAR_EXPENSES_PREFIX}:${scope || "local"}`)
    if (!raw) return []
    return normalizeRegularExpenses(JSON.parse(raw))
  } catch {
    return []
  }
}

function writeRegularExpenses(scope: string, expenses: readonly RegularExpense[]): void {
  try {
    localStorage.setItem(`${REGULAR_EXPENSES_PREFIX}:${scope || "local"}`, JSON.stringify(expenses))
  } catch {
    // ignore storage errors
  }
}

function defaultOctopusConfig(supabaseEnabled: boolean): OctopusPoolConfig {
  return {
    linkedCardId: supabaseEnabled ? null : CREDIT_CARDS[0]?.id ?? null,
    autoAddAmount: DEFAULT_OCTOPUS_AUTO_ADD_AMOUNT,
  }
}

function readOctopusConfig(scope: string, fallback: OctopusPoolConfig): OctopusPoolConfig {
  try {
    const raw = localStorage.getItem(`${OCTOPUS_CONFIG_PREFIX}:${scope || "local"}`)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<OctopusPoolConfig> | null
    if (!parsed || typeof parsed !== "object") return fallback
    const linkedCardId =
      typeof parsed.linkedCardId === "string" && parsed.linkedCardId.trim()
        ? parsed.linkedCardId.trim()
        : null
    const amt = Number(parsed.autoAddAmount)
    return {
      linkedCardId,
      autoAddAmount:
        Number.isFinite(amt) && amt >= 0 ? roundCents(amt) : fallback.autoAddAmount,
    }
  } catch {
    return fallback
  }
}

function writeOctopusConfig(scope: string, config: OctopusPoolConfig): void {
  try {
    localStorage.setItem(`${OCTOPUS_CONFIG_PREFIX}:${scope || "local"}`, JSON.stringify(config))
  } catch {
    // ignore storage errors
  }
}

function readHideAmounts(scope: string): boolean {
  try {
    return localStorage.getItem(`${HIDE_AMOUNTS_PREFIX}:${scope || "local"}`) === "1"
  } catch {
    return false
  }
}

function writeHideAmounts(scope: string, hidden: boolean): void {
  try {
    localStorage.setItem(`${HIDE_AMOUNTS_PREFIX}:${scope || "local"}`, hidden ? "1" : "0")
  } catch {
    // ignore storage errors
  }
}
const PIE_HIDDEN_KEY = "cashboard_pie_hidden_v2"
const INCOME_DAY_KEY = "cashboard_income_day_v1"
export const DEFAULT_PIE_HIDDEN_IDS = ["cat-loan"] as const

function readIncomeDay(): number {
  try {
    const raw = Number.parseInt(localStorage.getItem(INCOME_DAY_KEY) || "", 10)
    if (Number.isFinite(raw) && raw >= 1 && raw <= 31) return raw
  } catch {
    // ignore
  }
  return 28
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

function applyCatOrder(categories: ExpenseCategory[]): ExpenseCategory[] {
  const base = categories.map((cat) => ({ ...cat }))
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

function readCatOrder(): ExpenseCategory[] {
  return applyCatOrder(EXPENSE_CATEGORIES)
}

function readPieHiddenIds(): string[] {
  try {
    const raw = localStorage.getItem(PIE_HIDDEN_KEY)
    if (raw === null) return [...DEFAULT_PIE_HIDDEN_IDS]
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
  const [loginMode, setLoginMode] = useState<LoginMode>("dev")
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(!supabaseEnabled)
  const [ledgerReady, setLedgerReady] = useState(!supabaseEnabled)
  const [sessionPassword, setSessionPassword] = useState("")
  const [displayName, setDisplayName] = useState(DEFAULT_DISPLAY_NAME)
  const [comboRange, setComboRange] = useState<ComboRange>("YTD")
  const [cashAccounts, setCashAccountsState] = useState(() =>
    supabaseEnabled ? [] : CASH_ACCOUNTS.map((a) => ({ ...a }))
  )
  const [investmentAccounts, setInvestmentAccountsState] = useState(() =>
    supabaseEnabled ? [] : INVESTMENT_ACCOUNTS.map((a) => ({ ...a }))
  )
  const [expenseCategories, setExpenseCategories] = useState(readCatOrder)
  const [showComboBars, setShowComboBars] = useState(true)
  const [showComboLine, setShowComboLine] = useState(true)
  const [pieView, setPieView] = useState<PieView>("expense")
  const [pieShape, setPieShape] = useState<PieShape>("donut")
  const [catMonthIndex, setCatMonthIndex] = useState(5)
  const [pieHiddenIds, setPieHiddenIdsState] = useState<string[]>(readPieHiddenIds)
  const [pieHoveredId, setPieHoveredId] = useState<string | null>(null)
  const [pieSelectedId, setPieSelectedId] = useState<string | null>(null)
  const [kpiOrder] = useState<KpiId[]>(readKpiOrder)
  const [creditCards, setCreditCardsState] = useState<CreditCard[]>(
    supabaseEnabled ? [] : CREDIT_CARDS.map((card) => ({ ...card }))
  )
  const [bills, setBillsState] = useState<Bill[]>(() =>
    supabaseEnabled ? [] : BILLS.map((bill) => ({ ...bill }))
  )
  const [transactions, setTransactionsState] = useState<Transaction[]>(
    supabaseEnabled ? [] : TRANSACTIONS.map((tx) => ({ ...tx }))
  )
  const [monthlySeries, setMonthlySeries] = useState<MonthlyPoint[]>(() =>
    supabaseEnabled ? [] : MONTHLY_SERIES.map((point) => ({ ...point }))
  )
  const [catMonthlyHistory, setCatMonthlyHistory] = useState<MonthHistory[]>(() =>
    supabaseEnabled ? [] : CAT_MONTHLY_HISTORY.map((month) => ({ ...month, spentById: { ...month.spentById } }))
  )
  const [borrowLoanBalance, setBorrowLoanBalanceState] = useState(supabaseEnabled ? 0 : 10000)
  const [tlRecenter, setTlRecenter] = useState(0)
  const [incomeDay, setIncomeDayState] = useState<number>(() => readIncomeDay())
  const setIncomeDay = useCallback((day: number) => {
    const clamped = Math.min(31, Math.max(1, Math.trunc(Number(day) || 28)))
    setIncomeDayState(clamped)
    try {
      localStorage.setItem(INCOME_DAY_KEY, String(clamped))
    } catch {
      // ignore
    }
  }, [])
  const [calYear, setCalYear] = useState(2026)
  const [calMonth, setCalMonth] = useState(10)
  const [selectedCalDay, setSelectedCalDay] = useState(23)
  const [txRange, setTxRange] = useState<TxRange>("MTD")
  const [txFlow, setTxFlow] = useState<TxFlow>("All")
  const [txStatus, setTxStatus] = useState<TxStatusFilter>("All")
  const [txPaymentMethod, setTxPaymentMethod] = useState("All")
  const [txSearch, setTxSearch] = useState("")
  const [txCategory, setTxCategory] = useState("All")
  const [txDateStart, setTxDateStart] = useState("")
  const [txDateEnd, setTxDateEnd] = useState("")
  const [txReturnContext, setTxReturnContext] = useState<string | null>(null)
  const savedReturnStateRef = useRef<{
    scrollX: number
    scrollY: number
    comboRange: ComboRange
    showComboBars: boolean
    showComboLine: boolean
    pieView: PieView
    pieShape: PieShape
    catMonthIndex: number
    pieSelectedId: string | null
  } | null>(null)
  const pendingReturnScrollRef = useRef<{ scrollX: number; scrollY: number } | null>(null)
  const [ibPerfRange, setIbPerfRange] = useState<IbPerfRange>("YTD")
  const [ibPosMarket, setIbPosMarket] = useState<IbMarket>("All")
  const [ibPosSearch, setIbPosSearch] = useState("")
  const [ibCalYear, setIbCalYear] = useState(2026)
  const [ibCalMonth, setIbCalMonth] = useState(10)
  const [ibCalSelectedDay, setIbCalSelectedDay] = useState(25)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [hideAmounts, setHideAmountsState] = useState<boolean>(() => readHideAmounts("local"))
  const hideAmountsRef = useRef(hideAmounts)
  const hideAmountsWriteGenRef = useRef(0)
  const hideAmountsSyncInFlightRef = useRef(0)
  const [octopusConfig, setOctopusConfigState] = useState<OctopusPoolConfig>(() =>
    readOctopusConfig("local", defaultOctopusConfig(supabaseEnabled))
  )
  const octopusConfigRef = useRef(octopusConfig)
  const octopusWriteGenRef = useRef(0)
  const octopusSyncInFlightRef = useRef(0)
  const [regularExpenses, setRegularExpensesState] = useState<RegularExpense[]>(() =>
    supabaseEnabled ? [] : readRegularExpenses("local")
  )
  const regularExpensesRef = useRef(regularExpenses)
  const regularWriteGenRef = useRef(0)
  const regularSyncInFlightRef = useRef(0)
  const [budgetPlan, setBudgetPlanState] = useState<BudgetPlan>(() =>
    supabaseEnabled
      ? createEmptyBudgetPlan()
      : readBudgetPlan("local", DEFAULT_BUDGET_PLAN)
  )
  const budgetPlanRef = useRef(budgetPlan)
  const budgetWriteGenRef = useRef(0)
  const budgetSyncInFlightRef = useRef(0)
  const [budgetModal, setBudgetModal] = useState<{ focusCategoryKey?: string } | null>(null)
  const [txModal, setTxModal] = useState<TxDraft | null>(null)
  const [cardModal, setCardModal] = useState<CardDraft | null>(null)
  const [txDrawerId, setTxDrawerId] = useState<string | null>(null)
  const [todayISO, setTodayISO] = useState(supabaseEnabled ? hongKongTodayIso() : TODAY_ISO)
  const todayISORef = useRef(todayISO)
  const [dismissedPendingKeys, setDismissedPendingKeysState] = useState<string[]>([])
  const dismissedPendingKeysRef = useRef<string[]>([])
  const dismissWriteGenRef = useRef(0)
  const dismissSyncInFlightRef = useRef(0)
  const dismissSyncQueueRef = useRef(Promise.resolve())
  const [remotePendingItems, setRemotePendingItems] = useState<PendingConfirmation[]>([])
  const [refreshingPending, setRefreshingPending] = useState(false)
  const resolvedRemoteSnapshotRef = useRef(new Map<string, PendingConfirmation>())
  const [viewEpoch, setViewEpoch] = useState(0)
  const [actionHistory, setActionHistory] = useState<ActionHistoryEntry[]>([])
  const persistReady = useRef(false)
  const ledgerReadyRef = useRef(!supabaseEnabled)
  const userIdRef = useRef<string | null>(null)
  const accountsRef = useRef<LedgerAccount[]>([])
  const persistedAccounts = useRef<LedgerAccount[]>([])
  const transactionsRef = useRef(transactions)
  const creditCardsRef = useRef(creditCards)
  const cashRef = useRef(cashAccounts)
  const borrowRef = useRef(borrowLoanBalance)
  const savedDisplayNameRef = useRef(displayName)
  const ledgerQueue = useRef(Promise.resolve())
  const writeGen = useRef(0)
  const mountedRef = useRef(true)
  const previewLoadGen = useRef(0)
  const actionHistoryRef = useRef<ActionHistoryEntry[]>([])
  const actionHistoryQueueRef = useRef(Promise.resolve())
  const toastEntryIdRef = useRef(new Map<string, number>())

  useEffect(() => {
    todayISORef.current = todayISO
  }, [todayISO])

  const applyDismissedPendingKeys = useCallback(
    (
      nextKeys: readonly string[],
      options?: { persistRemote?: boolean; userId?: string | null }
    ) => {
      const pruned = pruneDismissedPendingKeys(nextKeys, todayISORef.current)
      dismissedPendingKeysRef.current = pruned
      setDismissedPendingKeysState(pruned)
      const uid = options?.userId !== undefined ? options.userId : userIdRef.current
      if (supabaseEnabled && uid) {
        writeDismissedPendingKeys(uid, pruned)
        if (options?.persistRemote) {
          dismissWriteGenRef.current += 1
          dismissSyncInFlightRef.current += 1
          dismissSyncQueueRef.current = dismissSyncQueueRef.current
            .then(async () => {
              await persistRemoteDismissedPendingKeys(dismissedPendingKeysRef.current)
            })
            .catch(() => {
              // Keep optimistic local state; next refresh reconciles with server.
            })
            .finally(() => {
              dismissSyncInFlightRef.current = Math.max(0, dismissSyncInFlightRef.current - 1)
            })
        }
      }
    },
    [supabaseEnabled]
  )

  const applyHideAmounts = useCallback(
    (
      nextHidden: boolean,
      options?: { persistRemote?: boolean; userId?: string | null }
    ) => {
      const hidden = Boolean(nextHidden)
      hideAmountsRef.current = hidden
      setAmountsHidden(hidden)
      setHideAmountsState(hidden)
      const uid = options?.userId !== undefined ? options.userId : userIdRef.current
      const scope = supabaseEnabled && uid ? uid : "local"
      writeHideAmounts(scope, hidden)
      if (supabaseEnabled && uid && options?.persistRemote) {
        hideAmountsWriteGenRef.current += 1
        hideAmountsSyncInFlightRef.current += 1
        dismissSyncQueueRef.current = dismissSyncQueueRef.current
          .then(async () => {
            await persistRemoteHideAmounts(hideAmountsRef.current)
          })
          .catch(() => {
            // Keep optimistic local state; next refresh reconciles with server.
          })
          .finally(() => {
            hideAmountsSyncInFlightRef.current = Math.max(0, hideAmountsSyncInFlightRef.current - 1)
          })
      }
    },
    [supabaseEnabled]
  )

  const toggleHideAmounts = useCallback(() => {
    applyHideAmounts(!hideAmountsRef.current, { persistRemote: true })
  }, [applyHideAmounts])

  const applyOctopusConfig = useCallback(
    (
      nextConfig: OctopusPoolConfig,
      options?: { persistRemote?: boolean; userId?: string | null }
    ) => {
      const normalized: OctopusPoolConfig = {
        linkedCardId: nextConfig.linkedCardId ? String(nextConfig.linkedCardId).trim() : null,
        autoAddAmount: roundCents(Math.max(0, Number(nextConfig.autoAddAmount) || 0)),
      }
      octopusConfigRef.current = normalized
      setOctopusConfigState(normalized)
      const uid = options?.userId !== undefined ? options.userId : userIdRef.current
      const scope = supabaseEnabled && uid ? uid : "local"
      writeOctopusConfig(scope, normalized)
      if (supabaseEnabled && uid && options?.persistRemote) {
        octopusWriteGenRef.current += 1
        octopusSyncInFlightRef.current += 1
        dismissSyncQueueRef.current = dismissSyncQueueRef.current
          .then(async () => {
            await persistRemoteOctopusConfig(octopusConfigRef.current)
          })
          .catch(() => {
            // Keep optimistic local state; next refresh reconciles with server.
          })
          .finally(() => {
            octopusSyncInFlightRef.current = Math.max(0, octopusSyncInFlightRef.current - 1)
          })
      }
    },
    [supabaseEnabled]
  )

  const setOctopusConfig = useCallback(
    (nextConfig: OctopusPoolConfig) => {
      applyOctopusConfig(nextConfig, { persistRemote: true })
    },
    [applyOctopusConfig]
  )

  const applyRegularExpenses = useCallback(
    (
      nextExpenses: readonly RegularExpense[],
      options?: { persistRemote?: boolean; userId?: string | null }
    ) => {
      const normalized = normalizeRegularExpenses(nextExpenses)
      regularExpensesRef.current = normalized
      setRegularExpensesState(normalized)
      const uid = options?.userId !== undefined ? options.userId : userIdRef.current
      const scope = supabaseEnabled && uid ? uid : "local"
      writeRegularExpenses(scope, normalized)
      if (supabaseEnabled && uid && options?.persistRemote) {
        regularWriteGenRef.current += 1
        regularSyncInFlightRef.current += 1
        dismissSyncQueueRef.current = dismissSyncQueueRef.current
          .then(async () => {
            await persistRemoteRegularExpenses(regularExpensesRef.current)
          })
          .catch(() => {
            // Keep optimistic local state; next refresh reconciles with server.
          })
          .finally(() => {
            regularSyncInFlightRef.current = Math.max(0, regularSyncInFlightRef.current - 1)
          })
      }
    },
    [supabaseEnabled]
  )

  const addRegularExpense = useCallback(
    (input: Omit<RegularExpense, "id">): RegularExpense => {
      const created: RegularExpense = {
        ...input,
        id: newRecordId(),
        description: input.description.trim(),
        dayOfMonth: Math.min(31, Math.max(1, Math.trunc(Number(input.dayOfMonth) || 1))),
        amount: roundCents(Math.abs(Number(input.amount) || 0)),
      }
      applyRegularExpenses([...regularExpensesRef.current, created], { persistRemote: true })
      return created
    },
    [applyRegularExpenses]
  )

  const updateRegularExpense = useCallback(
    (id: string, input: Omit<RegularExpense, "id">): RegularExpense | null => {
      let updated: RegularExpense | null = null
      const next = regularExpensesRef.current.map((item) => {
        if (item.id !== id) return item
        updated = {
          ...input,
          id,
          description: input.description.trim(),
          dayOfMonth: Math.min(31, Math.max(1, Math.trunc(Number(input.dayOfMonth) || 1))),
          amount: roundCents(Math.abs(Number(input.amount) || 0)),
        }
        return updated
      })
      if (updated) applyRegularExpenses(next, { persistRemote: true })
      return updated
    },
    [applyRegularExpenses]
  )

  const removeRegularExpense = useCallback(
    (id: string) => {
      applyRegularExpenses(
        regularExpensesRef.current.filter((item) => item.id !== id),
        { persistRemote: true }
      )
    },
    [applyRegularExpenses]
  )

  const applyBudgetPlan = useCallback(
    (
      nextPlan: BudgetPlan,
      options?: { persistRemote?: boolean; userId?: string | null }
    ) => {
      const normalized = normalizeBudgetPlan(nextPlan)
      budgetPlanRef.current = normalized
      setBudgetPlanState(normalized)
      const uid = options?.userId !== undefined ? options.userId : userIdRef.current
      const scope = supabaseEnabled && uid ? uid : "local"
      writeBudgetPlan(scope, normalized)
      if (supabaseEnabled && uid && options?.persistRemote) {
        budgetWriteGenRef.current += 1
        budgetSyncInFlightRef.current += 1
        dismissSyncQueueRef.current = dismissSyncQueueRef.current
          .then(async () => {
            await persistRemoteBudgetPlan(budgetPlanRef.current)
          })
          .catch(() => {
            // Keep optimistic local state; next refresh reconciles with server.
          })
          .finally(() => {
            budgetSyncInFlightRef.current = Math.max(0, budgetSyncInFlightRef.current - 1)
          })
      }
    },
    [supabaseEnabled]
  )

  const setBudgetPlan = useCallback(
    (nextPlan: BudgetPlan) => {
      applyBudgetPlan(nextPlan, { persistRemote: true })
    },
    [applyBudgetPlan]
  )

  const initials = computeInitials(displayName)
  const clearUndoHistory = useCallback(() => {
    actionHistoryRef.current = []
    setActionHistory([])
    toastEntryIdRef.current.clear()
  }, [])

  const toast = useCallback((title: string, message: string, badge = "badge-cyan", onUndo?: () => void) => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, title, message, badge, onUndo }])
    return id
  }, [])

  const publishAccounts = useCallback((accounts: LedgerAccount[]) => {
    accountsRef.current = accounts
    const cash = cashAccountsFrom(accounts)
    cashRef.current = cash
    setCashAccountsState(cash)
    setInvestmentAccountsState(investmentAccountsFrom(accounts))
  }, [])

  const applySnapshot = useCallback((ledger: LedgerSnapshot): boolean => {
    const ensured = ensureCashPoolLedgerAccounts(ledger.accounts, newRecordId)
    publishAccounts(ensured.accounts)
    persistedAccounts.current = ledger.accounts.map((account) => ({ ...account }))
    borrowRef.current = 0
    setBorrowLoanBalanceState(0)
    setBillsState([])
    transactionsRef.current = ledger.transactions
    setTransactionsState(ledger.transactions)
    creditCardsRef.current = ledger.creditCards
    setCreditCardsState(ledger.creditCards)
    const charts = chartsFromTransactions(ledger.transactions)
    setMonthlySeries(charts.monthlySeries)
    setCatMonthlyHistory(charts.catHistory)
    setExpenseCategories(applyCatOrder(charts.categories))
    setCatMonthIndex(Math.max(0, charts.catHistory.length - 1))
    return ensured.added
  }, [publishAccounts])

  const adoptLedger = useCallback((ledger: LedgerSnapshot): boolean => {
    const addedCashPools = applySnapshot(ledger)
    const today = hongKongTodayIso()
    setTodayISO(today)
    const parts = isoDateParts(today)
    if (parts) {
      setCalYear(parts.year)
      setCalMonth(parts.month - 1)
      setSelectedCalDay(parts.day)
    }
    return addedCashPools
  }, [applySnapshot])

  const enqueue = useCallback((work: () => Promise<void>): Promise<boolean> => {
    const gen = writeGen.current
    let settle: (ok: boolean) => void = () => {}
    const result = new Promise<boolean>((resolve) => {
      settle = resolve
    })
    ledgerQueue.current = ledgerQueue.current.then(async () => {
      if (writeGen.current !== gen) {
        settle(false)
        return
      }
      try {
        await work()
        settle(true)
      } catch {
        settle(false)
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
          const reconciled = reconcilePaidCardCycles(ledger.creditCards, hongKongTodayIso(), {
            transactions: ledger.transactions,
            actionHistory: actionHistoryRef.current,
          })
          applySnapshot(reconciled.changed ? { ...ledger, creditCards: reconciled.cards } : ledger)
          if (reconciled.changed) {
            void persistCreditCards(userId, ledger.creditCards, reconciled.cards, ledger.accounts).catch(() => {})
          }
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
    return result
  }, [applySnapshot, toast])

  const flushAccounts = useCallback(async (userId: string) => {
    const next = accountsRef.current
    const prev = persistedAccounts.current
    await persistAccounts(userId, prev, next)
    persistedAccounts.current = next.map((account) => ({ ...account }))
  }, [])

  const setTransactions = useCallback((
    updater: SetStateAction<Transaction[]>,
    options?: {
      adjustBalances?: boolean
      extraCashDeltas?: CashPoolDeltas
      adjustCardTxIds?: readonly string[]
    }
  ): Promise<boolean> => {
    if (supabaseEnabled && (!ledgerReadyRef.current || !persistReady.current || !userIdRef.current)) {
      return Promise.resolve(false)
    }
    const prev = transactionsRef.current
    const next = typeof updater === "function" ? updater(prev) : updater
    if (next === prev && !options?.extraCashDeltas) return Promise.resolve(true)
    const adjust = options?.adjustBalances !== false
    const cardsBefore = creditCardsRef.current
    const accountsBefore = accountsRef.current
    const cashBefore = cashRef.current
    let accountsAfter = accountsBefore
    let cardsAfter = cardsBefore

    if (supabaseEnabled) {
      const delta = adjust
        ? applyTransactionBalanceDelta(prev, next, accountsBefore, cardsBefore)
        : { accounts: accountsBefore, cards: cardsBefore }
      accountsAfter = applyLedgerCashPoolDeltas(delta.accounts, options?.extraCashDeltas)
      cardsAfter = delta.cards
    } else {
      const cashAfterTx = adjust
        ? applyDummyCashPoolTransactionDelta(prev, next, cashBefore)
        : cashBefore
      const cashAfter = applyCashPoolDeltas(cashAfterTx, options?.extraCashDeltas)
      if (cashAfter !== cashBefore) {
        cashRef.current = cashAfter
        setCashAccountsState(cashAfter)
      }
      if (adjust && options?.adjustCardTxIds?.length) {
        cardsAfter = applyCardDeltaForTxIds(prev, next, cardsBefore, options.adjustCardTxIds)
      }
    }

    transactionsRef.current = next
    setTransactionsState(next)
    if (accountsAfter !== accountsBefore) publishAccounts(accountsAfter)
    if (cardsAfter !== cardsBefore) {
      creditCardsRef.current = cardsAfter
      setCreditCardsState(cardsAfter)
    }
    if (!supabaseEnabled) return Promise.resolve(true)
    const userId = userIdRef.current
    if (!userId) return Promise.resolve(false)
    return enqueue(async () => {
      if (next !== prev) {
        await persistTransactions(userId, prev, next, accountsRef.current)
      }
      if (cardsAfter !== cardsBefore) {
        await persistCreditCards(userId, cardsBefore, cardsAfter, accountsRef.current)
      }
      if (accountsAfter !== accountsBefore) await flushAccounts(userId)
    })
  }, [enqueue, flushAccounts, publishAccounts, supabaseEnabled])

  const setCreditCards = useCallback((updater: SetStateAction<CreditCard[]>): Promise<boolean> => {
    if (supabaseEnabled && (!ledgerReadyRef.current || !persistReady.current || !userIdRef.current)) {
      return Promise.resolve(false)
    }
    const prev = creditCardsRef.current
    const requested = typeof updater === "function" ? updater(prev) : updater
    if (requested === prev) return Promise.resolve(true)
    let next = requested
    if (supabaseEnabled) {
      const prepared = prepareCreditAccounts(requested, accountsRef.current)
      next = prepared.cards
      accountsRef.current = prepared.accounts
    }
    creditCardsRef.current = next
    setCreditCardsState(next)
    if (!supabaseEnabled) return Promise.resolve(true)
    const userId = userIdRef.current
    if (!userId) return Promise.resolve(false)
    return enqueue(async () => {
      await flushAccounts(userId)
      await persistCreditCards(userId, prev, next, accountsRef.current)
    })
  }, [enqueue, flushAccounts, supabaseEnabled])

  const setCashAccounts = useCallback((updater: SetStateAction<typeof cashAccounts>): Promise<boolean> => {
    if (supabaseEnabled && (!ledgerReadyRef.current || !persistReady.current || !userIdRef.current)) {
      return Promise.resolve(false)
    }
    const prev = cashRef.current
    const rawNext = typeof updater === "function" ? updater(prev) : updater
    if (rawNext === prev) return Promise.resolve(true)
    const next = supabaseEnabled
      ? ensureCashPools(rawNext, newRecordId)
      : rawNext
    cashRef.current = next
    setCashAccountsState(next)
    if (!supabaseEnabled) return Promise.resolve(true)
    const userId = userIdRef.current
    if (!userId) return Promise.resolve(false)
    accountsRef.current = withCashBalances(accountsRef.current, next)
    return enqueue(() => flushAccounts(userId))
  }, [enqueue, flushAccounts, supabaseEnabled])

  const setBorrowLoanBalance = useCallback((updater: SetStateAction<number>): Promise<boolean> => {
    if (supabaseEnabled && (!ledgerReadyRef.current || !persistReady.current || !userIdRef.current)) {
      return Promise.resolve(false)
    }
    const prev = borrowRef.current
    const next = typeof updater === "function" ? updater(prev) : updater
    if (next === prev) return Promise.resolve(true)
    borrowRef.current = next
    setBorrowLoanBalanceState(next)
    return Promise.resolve(true)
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
    let loadingFor: string | null = null
    const applySession = async (event: string, nextSession: Session | null) => {
      if (cancelled) return
      if (event === "TOKEN_REFRESHED") {
        setSession(nextSession)
        return
      }
      if (event === "USER_UPDATED" && nextSession && loadedFor === nextSession.user.id) {
        setSession(nextSession)
        const named = displayNameFromUser(nextSession.user)
        savedDisplayNameRef.current = named
        setDisplayName(named)
        return
      }
      setSession(nextSession)
      const userId = nextSession?.user.id ?? null
      userIdRef.current = userId
      if (!nextSession) {
        loadedFor = null
        loadingFor = null
        persistReady.current = false
        ledgerReadyRef.current = false
        setLedgerReady(false)
        accountsRef.current = []
        persistedAccounts.current = []
        transactionsRef.current = []
        creditCardsRef.current = []
        cashRef.current = []
        borrowRef.current = 0
        setTransactionsState([])
        setCreditCardsState([])
        setCashAccountsState([])
        setInvestmentAccountsState([])
        setBorrowLoanBalanceState(0)
        setBillsState([])
        dismissWriteGenRef.current += 1
        dismissedPendingKeysRef.current = []
        setDismissedPendingKeysState([])
        hideAmountsWriteGenRef.current += 1
        applyHideAmounts(false, { userId: null })
        octopusWriteGenRef.current += 1
        applyOctopusConfig(defaultOctopusConfig(supabaseEnabled), { userId: null })
        regularWriteGenRef.current += 1
        applyRegularExpenses([], { userId: null })
        budgetWriteGenRef.current += 1
        applyBudgetPlan(createEmptyBudgetPlan(), { userId: null })
        setRemotePendingItems([])
        resolvedRemoteSnapshotRef.current.clear()
        clearUndoHistory()
        setAuthReady(true)
        return
      }
      const named = displayNameFromUser(nextSession.user)
      savedDisplayNameRef.current = named
      setDisplayName(named)
      const sessionDismissed = parseDismissedPendingKeysMeta(nextSession.user.user_metadata)
      const sessionHideAmounts = parseHideAmountsMeta(nextSession.user.user_metadata)
      const sessionOctopusConfig = parseOctopusConfigMeta(nextSession.user.user_metadata)
      const sessionRegularExpenses = parseRegularExpensesMeta(nextSession.user.user_metadata)
      const sessionBudgetPlan = parseBudgetPlanMeta(nextSession.user.user_metadata)
      if (loadedFor === userId) {
        if (sessionDismissed !== null && dismissSyncInFlightRef.current === 0) {
          applyDismissedPendingKeys(sessionDismissed, { userId })
        }
        if (sessionHideAmounts !== null && hideAmountsSyncInFlightRef.current === 0) {
          applyHideAmounts(sessionHideAmounts, { userId })
        }
        if (sessionOctopusConfig !== null && octopusSyncInFlightRef.current === 0) {
          applyOctopusConfig(sessionOctopusConfig, { userId })
        }
        if (sessionRegularExpenses !== null && regularSyncInFlightRef.current === 0) {
          applyRegularExpenses(sessionRegularExpenses, { userId })
        }
        if (sessionBudgetPlan !== null && budgetSyncInFlightRef.current === 0) {
          applyBudgetPlan(sessionBudgetPlan, { userId })
        }
        persistReady.current = true
        ledgerReadyRef.current = true
        setLedgerReady(true)
        setAuthReady(true)
        return
      }
      if (loadingFor === userId) {
        setAuthReady(true)
        return
      }
      loadingFor = userId
      persistReady.current = false
      ledgerReadyRef.current = false
      setLedgerReady(false)
      const localDismissed = readDismissedPendingKeys(userId!)
      const localHideAmounts = readHideAmounts(userId!)
      const defaultOcto = defaultOctopusConfig(supabaseEnabled)
      const localOctopusConfig = readOctopusConfig(userId!, defaultOcto)
      const localRegularExpenses = readRegularExpenses(userId!)
      const defaultBudget = createEmptyBudgetPlan()
      const localBudgetPlan = readBudgetPlan(userId!, defaultBudget)
      applyDismissedPendingKeys(sessionDismissed ?? localDismissed, { userId })
      applyHideAmounts(sessionHideAmounts ?? localHideAmounts, { userId })
      applyOctopusConfig(sessionOctopusConfig ?? localOctopusConfig, { userId })
      applyRegularExpenses(sessionRegularExpenses ?? localRegularExpenses, { userId })
      applyBudgetPlan(sessionBudgetPlan ?? localBudgetPlan, { userId })
      // Unblock navigation immediately once a remembered session is confirmed;
      // ledger data continues hydrating in the background (edits stay gated by ledgerReady).
      setAuthReady(true)
      const dismissGen = dismissWriteGenRef.current
      const hideGen = hideAmountsWriteGenRef.current
      const octoGen = octopusWriteGenRef.current
      const regGen = regularWriteGenRef.current
      const budgetGen = budgetWriteGenRef.current
      try {
        const [ledger, inbox, remotePrefs, history] = await Promise.all([
          loadLedger(nextSession.user.id),
          fetchPendingInbox(nextSession.user.id),
          fetchRemoteUserPreferences(),
          fetchActionHistory(nextSession.user.id),
        ])
        if (cancelled || userIdRef.current !== userId) return
        loadedFor = userId
        const reconciled = reconcilePaidCardCycles(ledger.creditCards, hongKongTodayIso(), {
          transactions: ledger.transactions,
          actionHistory: history,
        })
        const addedCashPools = adoptLedger(
          reconciled.changed ? { ...ledger, creditCards: reconciled.cards } : ledger
        )
        if (reconciled.changed) {
          void persistCreditCards(nextSession.user.id, ledger.creditCards, reconciled.cards, ledger.accounts).catch(() => {})
        }
        setRemotePendingItems(inbox)
        actionHistoryRef.current = history
        setActionHistory(history)
        if (dismissWriteGenRef.current === dismissGen && dismissSyncInFlightRef.current === 0) {
          if (remotePrefs.dismissedPendingKeys !== null) {
            applyDismissedPendingKeys(remotePrefs.dismissedPendingKeys, { userId })
          } else if (localDismissed.length > 0) {
            applyDismissedPendingKeys(localDismissed, { persistRemote: true, userId })
          }
        }
        if (hideAmountsWriteGenRef.current === hideGen && hideAmountsSyncInFlightRef.current === 0) {
          if (remotePrefs.hideAmounts !== null) {
            applyHideAmounts(remotePrefs.hideAmounts, { userId })
          } else if (localHideAmounts) {
            applyHideAmounts(localHideAmounts, { persistRemote: true, userId })
          }
        }
        if (octopusWriteGenRef.current === octoGen && octopusSyncInFlightRef.current === 0) {
          if (remotePrefs.octopusConfig !== null) {
            applyOctopusConfig(remotePrefs.octopusConfig, { userId })
          } else if (
            localOctopusConfig.linkedCardId !== defaultOcto.linkedCardId ||
            localOctopusConfig.autoAddAmount !== defaultOcto.autoAddAmount
          ) {
            applyOctopusConfig(localOctopusConfig, { persistRemote: true, userId })
          }
        }
        if (regularWriteGenRef.current === regGen && regularSyncInFlightRef.current === 0) {
          if (remotePrefs.regularExpenses !== null) {
            applyRegularExpenses(remotePrefs.regularExpenses, { userId })
          } else if (localRegularExpenses.length > 0) {
            applyRegularExpenses(localRegularExpenses, { persistRemote: true, userId })
          }
        }
        if (budgetWriteGenRef.current === budgetGen && budgetSyncInFlightRef.current === 0) {
          if (remotePrefs.budgetPlan !== null) {
            applyBudgetPlan(remotePrefs.budgetPlan, { userId })
          } else if (
            Object.keys(localBudgetPlan.categories).length > 0 ||
            localBudgetPlan.incomeMode !== "auto" ||
            localBudgetPlan.minMonthlySaving !== null ||
            localBudgetPlan.horizonMonths !== 6 ||
            localBudgetPlan.basis !== "savings"
          ) {
            applyBudgetPlan(localBudgetPlan, { persistRemote: true, userId })
          }
        }
        persistReady.current = true
        ledgerReadyRef.current = true
        setLedgerReady(true)
        if (addedCashPools && userId) {
          void enqueue(() => flushAccounts(userId))
        }
      } catch {
        if (!cancelled && userIdRef.current === userId) {
          ledgerReadyRef.current = false
          persistReady.current = false
          setLedgerReady(false)
          toast("Couldn't load ledger", "Editing is paused until the ledger loads.", "badge-amber")
        }
      } finally {
        if (loadingFor === userId) loadingFor = null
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
  }, [
    adoptLedger,
    applyBudgetPlan,
    applyDismissedPendingKeys,
    applyHideAmounts,
    applyOctopusConfig,
    applyRegularExpenses,
    clearUndoHistory,
    enqueue,
    flushAccounts,
    supabaseEnabled,
    toast,
  ])

  const loadLocalPreview = useCallback(async (gen: number) => {
    if (supabaseEnabled) return
    if (!import.meta.env.DEV || import.meta.env.MODE === "test") return
    const stale = () => previewLoadGen.current !== gen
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
          if (!stale()) {
            overlaidCards = overlay.creditCards
            setCashAccounts(ensureCashPools(overlay.cashAccounts))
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
      if (!csvResponse.ok || stale()) return
      let remap = {}
      if (remapResponse?.ok) {
        try {
          remap = parseEntertainmentRemapFile(await remapResponse.json())
        } catch {
          remap = {}
        }
      }
      const parsed = parseLedgerCsv(await csvResponse.text(), remap)
      if (stale() || !parsed.transactions.length) return
      const nextTransactions = overlaidCards
        ? markPostStatementCardExpenses(parsed.transactions, overlaidCards)
        : parsed.transactions
      setTransactions(nextTransactions, { adjustBalances: false })
      setMonthlySeries(parsed.monthlySeries)
      setCatMonthlyHistory(parsed.catHistory)
      setExpenseCategories(applyCatOrder(parsed.categories))
      setCatMonthIndex(Math.max(0, parsed.catHistory.length - 1))
    } catch {
      // Keep dummy data when the gitignored local file is absent.
    }
  }, [setCashAccounts, setCreditCards, setTransactions, supabaseEnabled])

  useEffect(() => {
    if (supabaseEnabled) return
    const gen = ++previewLoadGen.current
    void loadLocalPreview(gen)
    return () => {
      previewLoadGen.current += 1
    }
  }, [loadLocalPreview, supabaseEnabled])

  const liveCharts = useMemo(
    () => (supabaseEnabled ? chartsFromTransactions(transactions) : null),
    [supabaseEnabled, transactions]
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
        supabaseEnabled ? 0 : 2000,
        transactions
      ),
    [cashAccounts, creditCards, investmentAccounts, monthlySeriesView, borrowLoanBalance, supabaseEnabled, transactions]
  )
  const health = useMemo(
    () =>
      evaluateFinancialHealth({
        cashAccounts,
        creditCards,
        bills,
        transactions,
        incomeDay,
        todayISO,
      }),
    [cashAccounts, creditCards, bills, transactions, incomeDay, todayISO]
  )

  const projection = useMemo(
    () =>
      buildProjectionSummary({
        categories: expenseCategoriesView,
        catMonthlyHistory: catMonthlyHistoryView,
        monthlySeries: monthlySeriesView,
        regularExpenses,
        budgetPlan,
        totalCash: kpis.totalCash,
        fallbackMonthlyExpense: kpis.monthlyExpense,
        todayISO,
      }),
    [
      budgetPlan,
      catMonthlyHistoryView,
      expenseCategoriesView,
      kpis.monthlyExpense,
      kpis.totalCash,
      monthlySeriesView,
      regularExpenses,
      todayISO,
    ]
  )

  const refreshPendingInbox = useCallback(async () => {
    const userId = userIdRef.current
    if (!supabaseEnabled || !userId || !ledgerReadyRef.current) return
    const dismissGen = dismissWriteGenRef.current
    const hideGen = hideAmountsWriteGenRef.current
    const budgetGen = budgetWriteGenRef.current
    setRefreshingPending(true)
    try {
      const [inbox, remotePrefs] = await Promise.all([
        fetchPendingInbox(userId),
        fetchRemoteUserPreferences(),
      ])
      if (!mountedRef.current) return
      setRemotePendingItems(inbox)
      if (
        remotePrefs.dismissedPendingKeys !== null &&
        dismissWriteGenRef.current === dismissGen &&
        dismissSyncInFlightRef.current === 0
      ) {
        applyDismissedPendingKeys(remotePrefs.dismissedPendingKeys, { userId })
      }
      if (
        remotePrefs.hideAmounts !== null &&
        hideAmountsWriteGenRef.current === hideGen &&
        hideAmountsSyncInFlightRef.current === 0
      ) {
        applyHideAmounts(remotePrefs.hideAmounts, { userId })
      }
      if (
        remotePrefs.budgetPlan !== null &&
        budgetWriteGenRef.current === budgetGen &&
        budgetSyncInFlightRef.current === 0
      ) {
        applyBudgetPlan(remotePrefs.budgetPlan, { userId })
      }
    } finally {
      if (mountedRef.current) setRefreshingPending(false)
    }
  }, [applyBudgetPlan, applyDismissedPendingKeys, applyHideAmounts, supabaseEnabled])

  useEffect(() => {
    if (!supabaseEnabled) return
    const onResume = () => {
      if (document.visibilityState === "visible") void refreshPendingInbox()
    }
    const onFocus = () => {
      void refreshPendingInbox()
    }
    document.addEventListener("visibilitychange", onResume)
    window.addEventListener("focus", onFocus)
    return () => {
      document.removeEventListener("visibilitychange", onResume)
      window.removeEventListener("focus", onFocus)
    }
  }, [refreshPendingInbox, supabaseEnabled])

  const resolvePendingKeys = useCallback(
    (keysToAdd: readonly string[], status: "confirmed" | "dismissed" = "dismissed") => {
      if (!keysToAdd.length) return
      const localKeys: string[] = []
      const remoteIds: string[] = []
      for (const key of keysToAdd) {
        const rid = remotePendingIdFromKey(key)
        if (rid) remoteIds.push(rid)
        else localKeys.push(key)
      }
      if (localKeys.length) {
        const next = [...new Set([...dismissedPendingKeysRef.current, ...localKeys])]
        applyDismissedPendingKeys(next, { persistRemote: true })
      }
      if (remoteIds.length) {
        const idSet = new Set(remoteIds)
        setRemotePendingItems((prev) => {
          for (const item of prev) {
            if (item.remoteId && idSet.has(item.remoteId)) {
              resolvedRemoteSnapshotRef.current.set(item.remoteId, item)
            }
          }
          return prev.filter((item) => !item.remoteId || !idSet.has(item.remoteId))
        })
        const userId = userIdRef.current
        if (supabaseEnabled && userId) {
          void updatePendingInboxStatus(userId, remoteIds, status).catch(() => {
            void refreshPendingInbox()
          })
        }
      }
    },
    [applyDismissedPendingKeys, refreshPendingInbox, supabaseEnabled]
  )

  const unresolvePendingKeys = useCallback(
    (keysToRemove: readonly string[]) => {
      if (!keysToRemove.length) return
      const localSet = new Set<string>()
      const remoteIds: string[] = []
      for (const key of keysToRemove) {
        const rid = remotePendingIdFromKey(key)
        if (rid) remoteIds.push(rid)
        else localSet.add(key)
      }
      if (localSet.size) {
        const next = dismissedPendingKeysRef.current.filter((k) => !localSet.has(k))
        applyDismissedPendingKeys(next, { persistRemote: true })
      }
      if (remoteIds.length) {
        const restored = remoteIds
          .map((id) => resolvedRemoteSnapshotRef.current.get(id))
          .filter((item): item is PendingConfirmation => Boolean(item))
        if (restored.length) {
          setRemotePendingItems((prev) => {
            const existing = new Set(prev.map((item) => item.key))
            return [...restored.filter((item) => !existing.has(item.key)), ...prev]
          })
        }
        const userId = userIdRef.current
        if (supabaseEnabled && userId) {
          void updatePendingInboxStatus(userId, remoteIds, "pending").catch(() => {
            void refreshPendingInbox()
          })
        }
      }
    },
    [applyDismissedPendingKeys, refreshPendingInbox, supabaseEnabled]
  )

  const pendingConfirmationState = useMemo(
    () =>
      computePendingConfirmations({
        transactions,
        todayISO,
        incomeDay,
        regularExpenses,
        dismissedKeys: dismissedPendingKeys,
        externalItems: remotePendingItems,
      }),
    [transactions, todayISO, incomeDay, regularExpenses, dismissedPendingKeys, remotePendingItems]
  )

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const executeHistoryAction = useCallback(
    (action: LedgerUndoAction, direction: "undo" | "redo") => {
      switch (action.type) {
        case "tx-add": {
          const allTxs = [action.tx, ...(action.extraTxs ?? [])]
          const allIds = new Set(allTxs.map((tx) => tx.id))
          const aavsIds = action.extraTxs?.map((tx) => tx.id)
          if (direction === "undo") {
            setTransactions((prev) => prev.filter((tx) => !allIds.has(tx.id)), {
              extraCashDeltas: negateCashDeltas(action.extraCashDeltas),
              adjustCardTxIds: aavsIds,
            })
            if (action.pendingKey) unresolvePendingKeys([action.pendingKey])
          } else {
            setTransactions(
              (prev) => {
                const existing = new Set(prev.map((tx) => tx.id))
                return [...allTxs.filter((tx) => !existing.has(tx.id)), ...prev]
              },
              {
                extraCashDeltas: action.extraCashDeltas,
                adjustCardTxIds: aavsIds,
              }
            )
            if (action.pendingKey) resolvePendingKeys([action.pendingKey], "confirmed")
          }
          return
        }
        case "tx-update": {
          const target = direction === "undo" ? action.before : action.after
          const extra = action.extraTxs ?? []
          const extraIds = new Set(extra.map((tx) => tx.id))
          const aavsIds = extra.map((tx) => tx.id)
          if (direction === "undo") {
            setTransactions(
              (prev) =>
                prev
                  .filter((tx) => !extraIds.has(tx.id))
                  .map((tx) => (tx.id === target.id ? target : tx)),
              {
                extraCashDeltas: negateCashDeltas(action.extraCashDeltas),
                adjustCardTxIds: aavsIds,
              }
            )
          } else {
            setTransactions(
              (prev) => {
                const updated = prev.map((tx) => (tx.id === target.id ? target : tx))
                const existing = new Set(updated.map((tx) => tx.id))
                return [...extra.filter((tx) => !existing.has(tx.id)), ...updated]
              },
              {
                extraCashDeltas: action.extraCashDeltas,
                adjustCardTxIds: aavsIds,
              }
            )
          }
          return
        }
        case "tx-delete":
          if (direction === "undo") {
            setTransactions((prev) => {
              if (prev.some((tx) => tx.id === action.tx.id)) return prev
              const next = [...prev]
              next.splice(Math.min(action.index, next.length), 0, action.tx)
              return next
            })
          } else {
            setTransactions((prev) => prev.filter((tx) => tx.id !== action.tx.id))
          }
          return
        case "pending-confirm": {
          const allTxs = [...action.txs, ...(action.extraTxs ?? [])]
          const allIds = new Set(allTxs.map((tx) => tx.id))
          const aavsIds = action.extraTxs?.map((tx) => tx.id)
          if (direction === "undo") {
            setTransactions((prev) => prev.filter((tx) => !allIds.has(tx.id)), {
              extraCashDeltas: negateCashDeltas(action.extraCashDeltas),
              adjustCardTxIds: aavsIds,
            })
            unresolvePendingKeys(action.pendingKeys)
          } else {
            setTransactions(
              (prev) => {
                const existing = new Set(prev.map((tx) => tx.id))
                return [...allTxs.filter((tx) => !existing.has(tx.id)), ...prev]
              },
              {
                extraCashDeltas: action.extraCashDeltas,
                adjustCardTxIds: aavsIds,
              }
            )
            resolvePendingKeys(action.pendingKeys, "confirmed")
          }
          return
        }
        case "pending-dismiss":
          if (direction === "undo") unresolvePendingKeys(action.pendingKeys)
          else resolvePendingKeys(action.pendingKeys, "dismissed")
          return
        case "card-pay": {
          const settled = new Set(action.settledTxIds)
          const cardTarget = direction === "undo" ? action.prevCard : action.nextCard
          const cashDelta = direction === "undo" ? action.due : -action.due
          const txStatus = direction === "undo" ? "Pending" : "Paid"
          setCreditCards((prev) => prev.map((c) => (c.id === cardTarget.id ? cardTarget : c)))
          setCashAccounts((prev) => applyCashPoolDeltas(prev, { saving: cashDelta }))
          if (settled.size > 0) {
            setTransactions(
              (prev) => prev.map((tx) => (settled.has(tx.id) ? { ...tx, status: txStatus } : tx)),
              { adjustBalances: false }
            )
          }
          return
        }
        case "card-borrow": {
          const cardTarget = direction === "undo" ? action.prevCard : action.nextCard
          const cashDelta = direction === "undo" ? -action.maxBorrow : action.maxBorrow
          setCreditCards((prev) => prev.map((c) => (c.id === cardTarget.id ? cardTarget : c)))
          setCashAccounts((prev) => applyCashPoolDeltas(prev, { saving: cashDelta }))
          setBorrowLoanBalance((v) =>
            direction === "undo" ? Math.max(0, v - action.maxBorrow) : v + action.maxBorrow
          )
          if (direction === "undo") {
            setTransactions((prev) => prev.filter((tx) => tx.id !== action.tx.id), { adjustBalances: false })
          } else {
            setTransactions(
              (prev) => (prev.some((tx) => tx.id === action.tx.id) ? prev : [action.tx, ...prev]),
              { adjustBalances: false }
            )
          }
          return
        }
        case "pool-transfer": {
          const delta = direction === "undo" ? action.amount : -action.amount
          setCashAccounts((prev) =>
            applyCashPoolDeltas(prev, {
              [action.from]: delta,
              [action.to]: -delta,
            })
          )
          return
        }
        case "pool-balance": {
          const target = direction === "undo" ? action.prevBalance : action.nextBalance
          setCashAccounts((prev) => setCashPoolBalance(prev, action.pool, target))
          return
        }
      }
    },
    [resolvePendingKeys, setBorrowLoanBalance, setCashAccounts, setCreditCards, setTransactions, unresolvePendingKeys]
  )

  const enqueueHistoryDb = useCallback((work: (userId: string) => Promise<void>) => {
    const userId = userIdRef.current
    if (!supabaseEnabled || !userId) return
    actionHistoryQueueRef.current = actionHistoryQueueRef.current
      .then(() => work(userId))
      .catch(() => {
        // Ignore if user_action_history migration has not been applied yet.
      })
  }, [supabaseEnabled])

  const undoEntry = useCallback(
    (entry: ActionHistoryEntry, notify: boolean) => {
      if (!ensureEditable()) return
      if (entry.status !== "applied") return
      const next = actionHistoryRef.current.map((item) =>
        item.id === entry.id ? { ...item, status: "undone" as const } : item
      )
      actionHistoryRef.current = next
      setActionHistory(next)
      const toastId = toastEntryIdRef.current.get(entry.id)
      if (toastId != null) {
        toastEntryIdRef.current.delete(entry.id)
        setToasts((prev) => prev.filter((item) => item.id !== toastId))
      }
      executeHistoryAction(entry.action, "undo")
      enqueueHistoryDb((uid) => updateActionHistoryStatus(uid, entry.id, "undone"))
      if (notify) {
        const id = Date.now() + Math.random()
        setToasts((prev) => [...prev, { id, title: "Undone", message: entry.label, badge: "badge-amber" }])
      }
    },
    [enqueueHistoryDb, ensureEditable, executeHistoryAction]
  )

  const recordAction = useCallback(
    (label: string, message: string, badge: string, action: LedgerUndoAction) => {
      const entry: ActionHistoryEntry = {
        id: newRecordId(),
        label,
        action,
        status: "applied",
        createdAt: new Date().toISOString(),
      }
      const { next, removedIds } = pushActionHistory(actionHistoryRef.current, entry)
      actionHistoryRef.current = next
      setActionHistory(next)
      const toastId = toast(label, message, badge, () => {
        const latest = actionHistoryRef.current.find((item) => item.id === entry.id)
        if (latest) undoEntry(latest, false)
      })
      toastEntryIdRef.current.set(entry.id, toastId)
      enqueueHistoryDb(async (uid) => {
        if (removedIds.length) await deleteActionHistoryIds(uid, removedIds)
        await insertActionHistory(uid, entry)
      })
    },
    [enqueueHistoryDb, toast, undoEntry]
  )

  const undoLast = useCallback(() => {
    const entry = nextUndoEntry(actionHistoryRef.current)
    if (!entry) return
    undoEntry(entry, true)
  }, [undoEntry])

  const redoLast = useCallback(() => {
    if (!ensureEditable()) return
    const entry = nextRedoEntry(actionHistoryRef.current)
    if (!entry) return
    const next = actionHistoryRef.current.map((item) =>
      item.id === entry.id ? { ...item, status: "applied" as const } : item
    )
    actionHistoryRef.current = next
    setActionHistory(next)
    executeHistoryAction(entry.action, "redo")
    enqueueHistoryDb((uid) => updateActionHistoryStatus(uid, entry.id, "applied"))
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, title: "Redone", message: entry.label, badge: "badge-green" }])
  }, [enqueueHistoryDb, ensureEditable, executeHistoryAction])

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
    clearUndoHistory()
    const supabase = getSupabase()
    if (supabase) await supabase.auth.signOut()
    setSession(null)
  }, [clearUndoHistory])

  const savePreferences = useCallback(async () => {
    const trimmed = displayName.trim()
    if (!trimmed) {
      toast("Display name required", "Enter a display name.", "badge-amber")
      return false
    }
    if (!supabaseEnabled) {
      setDisplayName(trimmed)
      toast("Preferences saved", "Preview session only — nothing is stored", "badge-green")
      return true
    }
    const previous = savedDisplayNameRef.current
    setDisplayName(trimmed)
    const supabase = getSupabase()
    if (!supabase) {
      setDisplayName(previous)
      toast("Save failed", "Could not save your display name. Try again.", "badge-amber")
      return false
    }
    try {
      const { data, error } = await supabase.auth.updateUser({ data: { display_name: trimmed } })
      const meta = data.user?.user_metadata as { display_name?: string } | undefined
      const saved = String(meta?.display_name ?? "").trim()
      if (error || !data.user || saved !== trimmed) {
        setDisplayName(previous)
        toast("Save failed", "Could not save your display name. Try again.", "badge-amber")
        return false
      }
      savedDisplayNameRef.current = displayNameFromUser(data.user)
      setDisplayName(savedDisplayNameRef.current)
      toast("Preferences saved", "Display name saved to your account.", "badge-green")
      return true
    } catch {
      setDisplayName(previous)
      toast("Save failed", "Could not save your display name. Try again.", "badge-amber")
      return false
    }
  }, [displayName, supabaseEnabled, toast])

  const afterPersist = useCallback((writes: Promise<boolean> | Promise<boolean>[], done: () => void) => {
    void writes
    if (!supabaseEnabled || (ledgerReadyRef.current && persistReady.current)) {
      done()
    }
  }, [supabaseEnabled])

  const updateAccountPassword = useCallback(
    async (current: string, next: string, confirm: string) => {
      const supabase = getSupabase()
      if (!supabase) return false
      if (!current) {
        toast("Current password required", "Enter your current password", "badge-amber")
        return false
      }
      const result = validatePasswordChange({
        current,
        next,
        confirm,
        existing: current,
      })
      if (!result.ok) {
        toast(result.title, result.message, "badge-amber")
        return false
      }
      const email = session?.user.email
      if (!email) {
        toast("Password not updated", "Sign in again and try again.", "badge-amber")
        return false
      }
      const { error: verifyError } = await supabase.auth.signInWithPassword({ email, password: current })
      if (verifyError) {
        toast("Current password incorrect", "That does not match your account password", "badge-amber")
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
    [session?.user.email, toast]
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

  const drillToCategory = useCallback(
    (item: CatDrillItem, month: MonthHistory, flow: TxFlow = "All") => {
      savedReturnStateRef.current = {
        scrollX: typeof window !== "undefined" ? window.scrollX || 0 : 0,
        scrollY: typeof window !== "undefined" ? window.scrollY || 0 : 0,
        comboRange,
        showComboBars,
        showComboLine,
        pieView,
        pieShape,
        catMonthIndex,
        pieSelectedId: item.id,
      }
      pendingReturnScrollRef.current = null
      const parts = String(month.key || "2026-11").split("-")
      const year = Number.parseInt(parts[0] ?? "2026", 10) || 2026
      const monthIdx = (Number.parseInt(parts[1] ?? "11", 10) || 11) - 1
      const lastDay = new Date(year, monthIdx + 1, 0).getDate()
      const start = `${month.key}-01`
      const end = `${month.key}-${String(lastDay).padStart(2, "0")}`
      setTxCategory(item.categoryKey)
      setTxFlow(flow)
      setTxStatus("All")
      setTxPaymentMethod("All")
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
    [catMonthIndex, comboRange, pieShape, pieView, showComboBars, showComboLine, toast]
  )

  const prepareReturnToDashboard = useCallback(() => {
    const saved = savedReturnStateRef.current
    if (!saved) return
    setComboRange(saved.comboRange)
    setShowComboBars(saved.showComboBars)
    setShowComboLine(saved.showComboLine)
    setPieView(saved.pieView)
    setPieShape(saved.pieShape)
    setCatMonthIndex(saved.catMonthIndex)
    setPieSelectedId(saved.pieSelectedId)
    pendingReturnScrollRef.current = { scrollX: saved.scrollX, scrollY: saved.scrollY }
    savedReturnStateRef.current = null
  }, [])

  const consumeReturnScroll = useCallback(() => {
    const next = pendingReturnScrollRef.current
    pendingReturnScrollRef.current = null
    return next
  }, [])

  const resetTxFilters = useCallback(() => {
    setTxRange("MTD")
    setTxFlow("All")
    setTxStatus("All")
    setTxPaymentMethod("All")
    setTxSearch("")
    setTxCategory("All")
    setTxDateStart("")
    setTxDateEnd("")
    setTxReturnContext(null)
  }, [])

  const resetPageFilters = useCallback(() => {
    setComboRange("YTD")
    setShowComboBars(true)
    setShowComboLine(true)
    setPieView("expense")
    setPieShape("donut")
    setPieHoveredId(null)
    setPieSelectedId(null)
    setCatMonthIndex(Math.max(0, catMonthlyHistoryView.length - 1))
    const today = isoDateParts(todayISO)
    if (today) {
      setCalYear(today.year)
      setCalMonth(today.month - 1)
      setSelectedCalDay(today.day)
    }
    resetTxFilters()
    savedReturnStateRef.current = null
    pendingReturnScrollRef.current = null
    setIbPerfRange("YTD")
    setIbPosMarket("All")
    setIbPosSearch("")
    setIbCalYear(2026)
    setIbCalMonth(10)
    setIbCalSelectedDay(25)
    setTxModal(null)
    setCardModal(null)
    setBudgetModal(null)
    setTxDrawerId(null)
    setViewEpoch((epoch) => epoch + 1)
  }, [catMonthlyHistoryView.length, resetTxFilters, todayISO])

  const latestUndo = nextUndoEntry(actionHistory)
  const latestRedo = nextRedoEntry(actionHistory)

  return {
    supabaseEnabled,
    authReady,
    ledgerReady,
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
    savePreferences,
    afterPersist,
    initials,
    todayISO,
    comboRange,
    setComboRange,
    showComboBars,
    setShowComboBars,
    showComboLine,
    setShowComboLine,
    health,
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
    transactions,
    setTransactions,
    borrowLoanBalance,
    setBorrowLoanBalance,
    tlRecenter,
    setTlRecenter,
    incomeDay,
    setIncomeDay,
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
    txStatus,
    setTxStatus,
    txPaymentMethod,
    setTxPaymentMethod,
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
    prepareReturnToDashboard,
    consumeReturnScroll,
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
    hideAmounts,
    toggleHideAmounts,
    toasts,
    toast,
    dismissToast,
    kpis,
    drillToCategory,
    resetTxFilters,
    resetPageFilters,
    canUndo: Boolean(latestUndo),
    lastUndoLabel: latestUndo?.label ?? null,
    undoLast,
    canRedo: Boolean(latestRedo),
    lastRedoLabel: latestRedo?.label ?? null,
    redoLast,
    recordAction,
    actionHistory,
    viewEpoch,
    txModal,
    setTxModal,
    cardModal,
    setCardModal,
    budgetModal,
    setBudgetModal,
    txDrawerId,
    setTxDrawerId,
    expenseCategories: expenseCategoriesView,
    cashAccounts,
    setCashAccounts,
    octopusConfig,
    setOctopusConfig,
    regularExpenses,
    addRegularExpense,
    updateRegularExpense,
    removeRegularExpense,
    budgetPlan,
    setBudgetPlan,
    projection,
    investmentAccounts,
    monthlySeries: monthlySeriesView,
    catMonthlyHistory: catMonthlyHistoryView,
    pendingConfirmations: pendingConfirmationState.items,
    refreshPendingInbox,
    refreshingPending,
    resolvePendingKeys,
    unresolvePendingKeys,
  }
}

export function OsProvider({ children }: { children: ReactNode }) {
  const value = useOsState()
  setAmountsHidden(value.hideAmounts)
  return <OsContext.Provider value={value}>{children}</OsContext.Provider>
}

export function useOs() {
  const ctx = useContext(OsContext)
  if (!ctx) throw new Error("useOs must be used within OsProvider")
  return ctx
}
