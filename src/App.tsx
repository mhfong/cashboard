import { Navigate, Route, Routes } from "react-router"
import { AppShell } from "@/components/layout/AppShell.tsx"
import { BillingPage } from "@/pages/BillingPage.tsx"
import { DashboardPage } from "@/pages/DashboardPage.tsx"
import { InvestmentPage } from "@/pages/InvestmentPage.tsx"
import { LoginPage } from "@/pages/LoginPage.tsx"
import { SettingsPage } from "@/pages/SettingsPage.tsx"
import { TransactionsPage } from "@/pages/TransactionsPage.tsx"

function QuantixBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      aria-hidden
    >
      <div className="absolute inset-0 bg-[#16181d]" />
    </div>
  )
}

export function App() {
  return (
    <>
      <QuantixBackdrop />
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
    </>
  )
}
