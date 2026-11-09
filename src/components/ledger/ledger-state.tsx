import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { SEED_TRANSACTIONS } from "@/data/sample.ts"
import {
  applyQuickAdd,
  type ApplyQuickAddResult,
  type QuickAddDraft,
  type Transaction,
} from "@/lib/money.ts"

type LedgerState = {
  transactions: Transaction[]
  displayName: string
  setDisplayName: (name: string) => void
  addTransaction: (draft: QuickAddDraft) => ApplyQuickAddResult
}

const LedgerContext = createContext<LedgerState | null>(null)

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [transactions, setTransactions] = useState<Transaction[]>(() => [
    ...SEED_TRANSACTIONS,
  ])
  const [displayName, setDisplayName] = useState("Jason")
  const sequence = useRef(1)

  const addTransaction = useCallback(
    (draft: QuickAddDraft) => {
      const result = applyQuickAdd(
        transactions,
        draft,
        `sample-${sequence.current}`
      )
      if (result.ok) {
        sequence.current += 1
        setTransactions(result.transactions)
      }
      return result
    },
    [transactions]
  )

  const value = useMemo(
    () => ({ transactions, displayName, setDisplayName, addTransaction }),
    [transactions, displayName, addTransaction]
  )

  return (
    <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
  )
}

export function useLedger(): LedgerState {
  const context = useContext(LedgerContext)
  if (!context) {
    throw new Error("useLedger must be used within LedgerProvider")
  }
  return context
}
