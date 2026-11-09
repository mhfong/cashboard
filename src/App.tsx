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
      <div className="absolute -top-40 -left-24 size-[520px] rounded-full bg-[oklch(0.4_0.12_295/0.18)] blur-3xl" />
      <div className="absolute top-1/3 -right-24 size-[420px] rounded-full bg-[oklch(0.35_0.08_250/0.16)] blur-3xl" />
      <div className="absolute -bottom-32 left-1/3 size-[480px] rounded-full bg-[oklch(0.32_0.1_280/0.14)] blur-3xl" />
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
