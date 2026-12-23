import type { ReactNode } from "react"
import { Navigate, Route, Routes } from "react-router"
import { AppShell } from "@/components/layout/AppShell.tsx"
import { Toasts } from "@/components/os/Toasts.tsx"
import { OsProvider, useOs } from "@/os/store.tsx"
import { BillingPage } from "@/pages/BillingPage.tsx"
import { DashboardPage } from "@/pages/DashboardPage.tsx"
import { InvestmentPage } from "@/pages/InvestmentPage.tsx"
import { LoginPage } from "@/pages/LoginPage.tsx"
import { SettingsPage } from "@/pages/SettingsPage.tsx"
import { TransactionsPage } from "@/pages/TransactionsPage.tsx"

function RequireSession({ children }: { children: ReactNode }) {
  const { supabaseEnabled, authReady, session } = useOs()
  if (!supabaseEnabled) return children
  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-secondary">
        Loading…
      </div>
    )
  }
  if (!session) return <Navigate to="/login" replace />
  return children
}

export function App() {
  return (
    <OsProvider>
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <RequireSession>
              <AppShell />
            </RequireSession>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/billing" element={<BillingPage />} />
          <Route path="/investment" element={<InvestmentPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toasts />
    </OsProvider>
  )
}
