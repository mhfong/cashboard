import { useEffect, useRef, useState } from "react"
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
  const [swipeOffset, setSwipeOffset] = useState<number | null>(null)
  const [settleDurationMs, setSettleDurationMs] = useState(200)
  const swipeOffsetRef = useRef<number | null>(null)

  useEffect(() => {
    const MOBILE_MAX_W = 1023
    const SIDEBAR_WIDTH = 240
    const EDGE_ZONE_PX = 36
    const DEADZONE_PX = 8
    let gesture: {
      mode: "open" | "close"
      startX: number
      startY: number
      locked: boolean
      lastX: number
      lastT: number
      vx: number
    } | null = null

    function hasOpenOverlay() {
      return Boolean(txDrawerId || cardModal || budgetModal || txModal)
    }

    function updateOffset(next: number | null) {
      swipeOffsetRef.current = next
      setSwipeOffset(next)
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
        gesture = {
          mode: "open",
          startX: touch.clientX,
          startY: touch.clientY,
          locked: false,
          lastX: touch.clientX,
          lastT: performance.now(),
          vx: 0,
        }
      } else if (menuOpen) {
        gesture = {
          mode: "close",
          startX: touch.clientX,
          startY: touch.clientY,
          locked: false,
          lastX: touch.clientX,
          lastT: performance.now(),
          vx: 0,
        }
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

      if (!gesture.locked) {
        if (Math.abs(dx) < DEADZONE_PX && dy < DEADZONE_PX) return
        if (dy > Math.abs(dx) * 0.9) {
          gesture = null
          updateOffset(null)
          return
        }
        if ((gesture.mode === "open" && dx <= 0) || (gesture.mode === "close" && dx >= 0)) {
          if (Math.abs(dx) > 12) {
            gesture = null
            updateOffset(null)
          }
          return
        }
        gesture.locked = true
      }

      const now = performance.now()
      const dt = Math.max(1, now - gesture.lastT)
      const instantVx = (touch.clientX - gesture.lastX) / dt
      gesture.vx = gesture.vx * 0.35 + instantVx * 0.65
      gesture.lastX = touch.clientX
      gesture.lastT = now

      const nextTranslateX =
        gesture.mode === "open"
          ? Math.max(-SIDEBAR_WIDTH, Math.min(0, -SIDEBAR_WIDTH + Math.max(0, dx)))
          : Math.max(-SIDEBAR_WIDTH, Math.min(0, dx))
      updateOffset(nextTranslateX)
    }

    function finishGesture() {
      if (!gesture) return
      const current = gesture
      gesture = null
      if (!current.locked) {
        updateOffset(null)
        return
      }
      const currentOffset =
        swipeOffsetRef.current ?? (current.mode === "open" ? -SIDEBAR_WIDTH : 0)
      const progress = (SIDEBAR_WIDTH + currentOffset) / SIDEBAR_WIDTH
      const shouldOpen =
        current.mode === "open"
          ? progress >= 0.45 || current.vx >= 0.35
          : !(progress <= 0.55 || current.vx <= -0.35)
      const duration = Math.round(
        Math.max(110, Math.min(240, 220 - Math.abs(current.vx) * 90))
      )
      setSettleDurationMs(duration)
      updateOffset(null)
      setMenuOpen(shouldOpen)
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true })
    window.addEventListener("touchmove", onTouchMove, { passive: true })
    window.addEventListener("touchend", finishGesture, { passive: true })
    window.addEventListener("touchcancel", finishGesture, { passive: true })
    return () => {
      window.removeEventListener("touchstart", onTouchStart)
      window.removeEventListener("touchmove", onTouchMove)
      window.removeEventListener("touchend", finishGesture)
      window.removeEventListener("touchcancel", finishGesture)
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

  const backdropProgress =
    swipeOffset !== null ? Math.max(0, Math.min(1, (240 + swipeOffset) / 240)) : menuOpen ? 1 : 0

  return (
    <div
      data-route={routeKey}
      className="app-shell-ambient flex min-h-screen overflow-x-clip text-ink-body"
    >
      {menuOpen || swipeOffset !== null ? (
        <button
          type="button"
          aria-label="Close navigation"
          style={{
            opacity: backdropProgress,
            transition: swipeOffset !== null ? "none" : `opacity ${settleDurationMs}ms ease-out`,
          }}
          className="modal-backdrop fixed inset-0 z-40 lg:hidden"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <Sidebar
        expanded={sidebarExpanded}
        onToggleExpand={() => setSidebarExpanded((prev) => !prev)}
        style={
          swipeOffset !== null
            ? { transform: `translateX(${swipeOffset}px)`, transition: "none" }
            : {
                transitionDuration: `${settleDurationMs}ms`,
                transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
              }
        }
        className={
          swipeOffset !== null
            ? undefined
            : menuOpen
              ? "translate-x-0"
              : "-translate-x-full lg:translate-x-0"
        }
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
