import { render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Session } from "@supabase/supabase-js"
import { App } from "@/App.tsx"

const harness = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  loadLedger: vi.fn(),
  fetchPendingInbox: vi.fn(),
  fetchRemoteUserPreferences: vi.fn(),
  fetchActionHistory: vi.fn(),
}))

vi.mock("@/os/supabase.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/os/supabase.ts")>()
  return {
    ...actual,
    isSupabaseConfigured: () => true,
    getSupabase: () => ({
      auth: {
        getSession: harness.getSession,
        onAuthStateChange: harness.onAuthStateChange,
      },
    }),
  }
})

vi.mock("@/os/supabase-sync.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/os/supabase-sync.ts")>()
  return {
    ...actual,
    loadLedger: harness.loadLedger,
    fetchPendingInbox: harness.fetchPendingInbox,
    fetchRemoteUserPreferences: harness.fetchRemoteUserPreferences,
    fetchActionHistory: harness.fetchActionHistory,
  }
})

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

const FAKE_SESSION = {
  access_token: "tok",
  refresh_token: "ref",
  expires_in: 3600,
  token_type: "bearer",
  user: {
    id: "user-1",
    email: "user@example.com",
    user_metadata: { display_name: "Test User" },
  },
} as unknown as Session

describe("instant session restore", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    harness.fetchPendingInbox.mockResolvedValue([])
    harness.fetchRemoteUserPreferences.mockResolvedValue({
      dismissedPendingKeys: null,
      hideAmounts: null,
      octopusConfig: null,
      regularExpenses: null,
      budgetPlan: null,
    })
    harness.fetchActionHistory.mockResolvedValue([])
  })

  it("hides the login form while checking session, enters dashboard immediately on saved session without waiting for loadLedger, and dedupes concurrent INITIAL_SESSION loads", async () => {
    const sessionGate = deferred<{ data: { session: Session | null } }>()
    const ledgerGate = deferred<{
      accounts: []
      transactions: []
      creditCards: []
      cashAccounts: []
      investmentAccounts: []
      bills: []
      borrowLoanBalance: number
    }>()

    const authCb: { current: ((event: string, session: Session | null) => void) | null } = {
      current: null,
    }
    harness.onAuthStateChange.mockImplementation((cb: (event: string, session: Session | null) => void) => {
      authCb.current = cb
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    harness.getSession.mockReturnValue(sessionGate.promise)
    harness.loadLedger.mockReturnValue(ledgerGate.promise)

    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    )

    // Before session check completes, never flash the email/password login form
    expect(screen.getByText("Restoring session…")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Welcome back" })).not.toBeInTheDocument()

    // Simulate both onAuthStateChange("INITIAL_SESSION") and getSession() returning the saved session
    authCb.current?.("INITIAL_SESSION", FAKE_SESSION)
    sessionGate.resolve({ data: { session: FAKE_SESSION } })

    // Should navigate straight into Dashboard while loadLedger is STILL unresolved
    expect(await screen.findByRole("heading", { name: "Dashboard", level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Welcome back" })).not.toBeInTheDocument()
    expect(harness.loadLedger).toHaveBeenCalledTimes(1)

    ledgerGate.resolve({
      accounts: [],
      transactions: [],
      creditCards: [],
      cashAccounts: [],
      investmentAccounts: [],
      bills: [],
      borrowLoanBalance: 0,
    })
    await waitFor(() => {
      expect(harness.loadLedger).toHaveBeenCalledTimes(1)
    })
  })

  it("shows the login form once session check confirms the user is signed out", async () => {
    harness.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
    harness.getSession.mockResolvedValue({ data: { session: null } })

    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    )

    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument()
  })
})
