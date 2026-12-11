import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils.ts"

export const PTR_MOBILE_MAX_WIDTH = 1023
export const PTR_DEADZONE_PX = 10
export const PTR_THRESHOLD_PX = 64
export const PTR_MAX_PULL_PX = 88

function canStartPull(target: EventTarget | null): boolean {
  if (typeof window === "undefined") return false
  if (window.innerWidth > PTR_MOBILE_MAX_WIDTH) return false
  const scrollTop = window.scrollY || document.documentElement.scrollTop || 0
  if (scrollTop > 0) return false

  let el = target instanceof Element ? target : null
  if (el?.closest('[role="dialog"], [aria-modal="true"], input, textarea, select, [data-cat-holding="true"], [data-cat-dragging="true"]')) {
    return false
  }
  while (el && el !== document.body) {
    if (el.scrollTop > 0) return false
    el = el.parentElement
  }
  return true
}

function defaultReload() {
  window.location.reload()
}

export function PullToRefresh({
  disabled = false,
  onRefresh = defaultReload,
}: {
  disabled?: boolean
  onRefresh?: () => void
}) {
  const [pullDistance, setPullDistance] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const gestureRef = useRef({ active: false, engaged: false, startX: 0, startY: 0 })
  const pullRef = useRef(0)
  const onRefreshRef = useRef(onRefresh)
  const disabledRef = useRef(disabled)
  const refreshingRef = useRef(refreshing)

  useEffect(() => {
    onRefreshRef.current = onRefresh
  }, [onRefresh])

  useEffect(() => {
    disabledRef.current = disabled
    if (disabled) {
      gestureRef.current.active = false
      gestureRef.current.engaged = false
      pullRef.current = 0
    }
  }, [disabled])

  useEffect(() => {
    refreshingRef.current = refreshing
  }, [refreshing])

  useEffect(() => {
    let resetTimer = 0

    function resetGesture() {
      gestureRef.current.active = false
      gestureRef.current.engaged = false
      pullRef.current = 0
      setPullDistance(0)
    }

    function onTouchStart(event: TouchEvent) {
      if (disabledRef.current || refreshingRef.current) return
      if (event.touches.length !== 1) return
      if (!canStartPull(event.target)) return
      const touch = event.touches[0]
      if (!touch) return
      gestureRef.current = {
        active: true,
        engaged: false,
        startX: touch.clientX,
        startY: touch.clientY,
      }
    }

    function onTouchMove(event: TouchEvent) {
      const g = gestureRef.current
      if (!g.active || disabledRef.current || refreshingRef.current) return
      if (event.touches.length !== 1) {
        resetGesture()
        return
      }
      const touch = event.touches[0]
      if (!touch) return
      const dx = touch.clientX - g.startX
      const dy = touch.clientY - g.startY

      if (!g.engaged) {
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) {
          resetGesture()
          return
        }
        if (dy < PTR_DEADZONE_PX) return
        g.engaged = true
      }

      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0
      if (scrollTop > 0) {
        resetGesture()
        return
      }

      const nextPull = Math.min(PTR_MAX_PULL_PX, Math.max(0, (dy - PTR_DEADZONE_PX) * 0.5))
      pullRef.current = nextPull
      setPullDistance(nextPull)
    }

    function onTouchEnd() {
      const g = gestureRef.current
      const pulled = pullRef.current
      if (!g.active) return
      g.active = false
      g.engaged = false
      if (pulled >= PTR_THRESHOLD_PX && !disabledRef.current && !refreshingRef.current) {
        pullRef.current = PTR_THRESHOLD_PX
        setPullDistance(PTR_THRESHOLD_PX)
        setRefreshing(true)
        onRefreshRef.current()
        resetTimer = window.setTimeout(() => {
          setRefreshing(false)
          pullRef.current = 0
          setPullDistance(0)
        }, 4000)
        return
      }
      pullRef.current = 0
      setPullDistance(0)
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true })
    window.addEventListener("touchmove", onTouchMove, { passive: true })
    window.addEventListener("touchend", onTouchEnd, { passive: true })
    window.addEventListener("touchcancel", resetGesture, { passive: true })
    return () => {
      window.clearTimeout(resetTimer)
      window.removeEventListener("touchstart", onTouchStart)
      window.removeEventListener("touchmove", onTouchMove)
      window.removeEventListener("touchend", onTouchEnd)
      window.removeEventListener("touchcancel", resetGesture)
    }
  }, [])

  if (disabled || (!refreshing && pullDistance <= 0)) return null

  const ready = pullDistance >= PTR_THRESHOLD_PX
  const progress = Math.min(1, pullDistance / PTR_THRESHOLD_PX)

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="pull-to-refresh"
      className="pointer-events-none fixed left-1/2 z-40 -translate-x-1/2 lg:hidden"
      style={{
        top: `${Math.round(58 + Math.min(pullDistance, PTR_MAX_PULL_PX) * 0.35)}px`,
        opacity: refreshing ? 1 : Math.min(1, pullDistance / 28),
      }}
    >
      <div
        className={cn(
          "flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-[11px] font-medium shadow-xl backdrop-blur-md transition-colors",
          ready || refreshing
            ? "border-[#68d391]/45 bg-[#161922]/95 text-accent-green"
            : "border-strong bg-[#161922]/95 text-[#cbd5e1]"
        )}
      >
        <svg
          className={cn("h-3.5 w-3.5 shrink-0", refreshing && "animate-spin")}
          style={refreshing ? undefined : { transform: `rotate(${Math.round(progress * 180)}deg)` }}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <polyline points="21 3 21 9 15 9" />
        </svg>
        <span>{refreshing ? "Refreshing..." : ready ? "Release to refresh" : "Pull to refresh"}</span>
      </div>
    </div>
  )
}
