import { useEffect, useState } from "react"
import { Outlet, useLocation, useNavigate } from "react-router"
import { CommandPalette } from "@/components/os/CommandPalette.tsx"
import { GlobalTransactionOverlays } from "@/components/os/GlobalTransactionOverlays.tsx"
import { MobileFab } from "@/components/os/MobileFab.tsx"
import { PullToRefresh } from "@/components/os/PullToRefresh.tsx"
import { ShellHeader } from "@/components/layout/ShellHeader.tsx"
import { Sidebar } from "@/components/layout/Sidebar.tsx"
import { useOs } from "@/os/store.tsx"

export function AppShell() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const {
    setTxDrawerId,
    setCardModal,
    cardModal,
    setBudgetModal,
    budgetModal,
    setTxModal,
    txModal,
    txDrawerId,
    resetPageFilters,
    consumeReturnScroll,
    undoLast,
    redoLast,
    viewEpoch,
    signOut,
  } = useOs()
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarExpanded, setSidebarExpanded] = useState(false)
  const [cmdOpen, setCmdOpen] = useState(false)

  useEffect(() => {
    let rafId = 0
    function onPointerMove(event: PointerEvent) {
      if (event.pointerType === "touch") return
      if (rafId) return
      const { clientX, clientY, target } = event
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        if (!(target instanceof Element)) return
        const card = target.closest<HTMLElement>(".saas-card, .billing-card-item, .pool-card-item")
        if (!card) return
        const rect = card.getBoundingClientRect()
        card.style.setProperty("--spot-x", `${Math.round(clientX - rect.left)}px`)
        card.style.setProperty("--spot-y", `${Math.round(clientY - rect.top)}px`)
      })
    }
    window.addEventListener("pointermove", onPointerMove, { passive: true })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener("pointermove", onPointerMove)
    }
  }, [])

  useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false
      const tag = target.tagName
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable
    }
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setCmdOpen((prev) => !prev)
        return
      }
      if (event.key === "Escape") {
        setCmdOpen(false)
        setTxDrawerId(null)
        setCardModal(null)
        setBudgetModal(null)
        setTxModal(null)
        setMenuOpen(false)
        return
      }
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "z") {
        if (isEditableTarget(event.target)) return
        event.preventDefault()
        if (event.shiftKey) redoLast()
        else undoLast()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [redoLast, setBudgetModal, setCardModal, setTxDrawerId, setTxModal, undoLast])

  useEffect(() => {
    const restore = pathname === "/dashboard" ? consumeReturnScroll() : null
    if (restore) {
      window.scrollTo({ top: restore.scrollY, left: restore.scrollX })
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: restore.scrollY, left: restore.scrollX })
      })
      return
    }
    window.scrollTo({ top: 0, left: 0 })
  }, [consumeReturnScroll, pathname])

  const routeKey = pathname.replace(/^\//, "").split("/")[0] || "dashboard"

  return (
    <div
      data-route={routeKey}
      className="app-shell-ambient flex min-h-screen overflow-x-clip text-[#e2e8f0]"
    >
      {menuOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <Sidebar
        expanded={sidebarExpanded}
        onToggleExpand={() => setSidebarExpanded((prev) => !prev)}
        className={menuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        onNavigate={() => {
          resetPageFilters()
          setMenuOpen(false)
          window.scrollTo({ top: 0, left: 0 })
        }}
        onLogout={() => {
          void signOut().then(() => navigate("/login"))
        }}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <ShellHeader onMenu={() => setMenuOpen(true)} onOpenCommand={() => setCmdOpen(true)} />
        <PullToRefresh disabled={menuOpen || cmdOpen || Boolean(txDrawerId || cardModal || budgetModal || txModal)} />
        <Outlet key={viewEpoch} />
      </div>
      <MobileFab />
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
      <GlobalTransactionOverlays />
    </div>
  )
}
