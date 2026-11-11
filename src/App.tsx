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
      <div className="absolute -top-40 -left-24 size-[560px] rounded-full bg-[#1B1738] opacity-80 blur-3xl" />
      <div className="absolute top-16 left-8 size-[360px] rounded-full bg-[#191633] opacity-70 blur-3xl" />
      <div className="absolute -top-24 -right-16 size-[420px] rounded-full bg-[#071323] blur-3xl" />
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
