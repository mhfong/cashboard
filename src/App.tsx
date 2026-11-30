import { Navigate, Route, Routes } from "react-router"
import { AppShell } from "@/components/layout/AppShell.tsx"
import { Toasts } from "@/components/os/Toasts.tsx"
import { OsProvider } from "@/os/store.tsx"
import { BillingPage } from "@/pages/BillingPage.tsx"
import { DashboardPage } from "@/pages/DashboardPage.tsx"
import { InvestmentPage } from "@/pages/InvestmentPage.tsx"
import { LoginPage } from "@/pages/LoginPage.tsx"
import { SettingsPage } from "@/pages/SettingsPage.tsx"
import { TransactionsPage } from "@/pages/TransactionsPage.tsx"

export function App() {
  return (
    <OsProvider>
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route element={<AppShell />}>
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
