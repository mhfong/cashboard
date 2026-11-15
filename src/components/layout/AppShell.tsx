import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Outlet, useLocation } from "react-router"
import { LedgerProvider } from "@/components/ledger/ledger-state.tsx"
import { MobileNav, Sidebar } from "@/components/layout/Sidebar.tsx"

export function AppShell() {
  const location = useLocation()
  const reduce = useReducedMotion()

  return (
    <LedgerProvider>
      <div className="mx-auto flex min-h-svh w-full max-w-[1500px] overflow-x-hidden">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileNav />
          <main className="min-w-0 flex-1 overflow-x-hidden px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </LedgerProvider>
  )
}
