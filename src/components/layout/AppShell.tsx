import { useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Outlet, useLocation } from "react-router"
import { LedgerProvider } from "@/components/ledger/ledger-state.tsx"
import { ShellHeader } from "@/components/layout/ShellHeader.tsx"
import { Sidebar } from "@/components/layout/Sidebar.tsx"
import { ObsidianProvider } from "@/obsidian/state.tsx"

export function AppShell() {
  const location = useLocation()
  const reduce = useReducedMotion()
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <LedgerProvider>
      <ObsidianProvider>
      <div className="flex min-h-svh overflow-x-hidden bg-[#16181d] text-[#e2e8f0]">
        <Sidebar className="hidden lg:flex" />
        <AnimatePresence>
          {menuOpen ? (
            <div className="fixed inset-0 z-40 lg:hidden">
              <motion.button
                type="button"
                aria-label="Close navigation"
                className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMenuOpen(false)}
              />
              <motion.div
                className="absolute inset-y-0 left-0"
                initial={{ x: -240 }}
                animate={{ x: 0 }}
                exit={{ x: -240 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
              >
                <Sidebar
                  className="relative"
                  onNavigate={() => setMenuOpen(false)}
                />
              </motion.div>
            </div>
          ) : null}
        </AnimatePresence>
        <div className="flex min-w-0 flex-1 flex-col">
          <ShellHeader onMenu={() => setMenuOpen(true)} />
          <main className="mx-auto min-w-0 w-full max-w-[1440px] flex-1 overflow-x-hidden px-7 pt-6 pb-12">
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
      </ObsidianProvider>
    </LedgerProvider>
  )
}
