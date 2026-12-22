import { useEffect, useState } from "react"
import { Outlet, useLocation, useNavigate } from "react-router"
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

  useEffect(() => {
    const MOBILE_MAX_W = 1023
    const EDGE_ZONE_PX = 36
    const SWIPE_THRESHOLD_PX = 48
    let gesture: { mode: "open" | "close"; startX: number; startY: number } | null = null

    function hasOpenOverlay() {
      return Boolean(txDrawerId || cardModal || budgetModal || txModal)
    }

    function onTouchStart(event: TouchEvent) {
      if (window.innerWidth > MOBILE_MAX_W || event.touches.length !== 1 || hasOpenOverlay()) {
        gesture = null
        return
      }
      const touch = event.touches[0]
      if (!touch) return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('[role="dialog"], [aria-modal="true"], input, textarea, select, [data-cat-holding="true"], [data-cat-dragging="true"]')) {
        gesture = null
        return
      }
      if (!menuOpen && touch.clientX <= EDGE_ZONE_PX) {
        gesture = { mode: "open", startX: touch.clientX, startY: touch.clientY }
      } else if (menuOpen) {
        gesture = { mode: "close", startX: touch.clientX, startY: touch.clientY }
      } else {
        gesture = null
      }
    }

    function onTouchMove(event: TouchEvent) {
      if (!gesture || event.touches.length !== 1) return
      const touch = event.touches[0]
      if (!touch) return
      const dx = touch.clientX - gesture.startX
      const dy = Math.abs(touch.clientY - gesture.startY)
      if (dy > 28 && Math.abs(dx) < dy) {
        gesture = null
        return
      }
      if (gesture.mode === "open" && dx >= SWIPE_THRESHOLD_PX && dx > dy * 1.4) {
        gesture = null
        setMenuOpen(true)
      } else if (gesture.mode === "close" && -dx >= SWIPE_THRESHOLD_PX && -dx > dy * 1.4) {
        gesture = null
        setMenuOpen(false)
      }
    }

    function resetGesture() {
      gesture = null
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true })
    window.addEventListener("touchmove", onTouchMove, { passive: true })
    window.addEventListener("touchend", resetGesture, { passive: true })
    window.addEventListener("touchcancel", resetGesture, { passive: true })
    return () => {
      window.removeEventListener("touchstart", onTouchStart)
      window.removeEventListener("touchmove", onTouchMove)
      window.removeEventListener("touchend", resetGesture)
      window.removeEventListener("touchcancel", resetGesture)
    }
  }, [budgetModal, cardModal, menuOpen, txDrawerId, txModal])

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
      if (event.key === "Escape") {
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
        <ShellHeader onMenu={() => setMenuOpen(true)} />
        <PullToRefresh disabled={menuOpen || Boolean(txDrawerId || cardModal || budgetModal || txModal)} />
        <Outlet key={viewEpoch} />
      </div>
      <MobileFab />
      <GlobalTransactionOverlays />
    </div>
  )
}
