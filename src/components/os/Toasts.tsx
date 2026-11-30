import { useEffect, useRef } from "react"
import { useLocation } from "react-router"
import { Undo2 } from "lucide-react"
import { useOs } from "@/os/store.tsx"
import type { Toast } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

const TOAST_MS = 5000

function ToastItem({
  toast,
  dismissToast,
}: {
  toast: Toast
  dismissToast: (id: number) => void
}) {
  const remainingRef = useRef(TOAST_MS)
  const startedRef = useRef(0)
  const timerRef = useRef<number | null>(null)
  const hoveringRef = useRef(false)
  const dismissRef = useRef(dismissToast)
  const armRef = useRef<() => void>(() => {})
  const clearRef = useRef<() => void>(() => {})

  useEffect(() => {
    dismissRef.current = dismissToast
  }, [dismissToast])

  useEffect(() => {
    function clearTimer() {
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
    function armTimer() {
      clearTimer()
      startedRef.current = Date.now()
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        if (hoveringRef.current) return
        dismissRef.current(toast.id)
      }, remainingRef.current)
    }
    remainingRef.current = TOAST_MS
    clearRef.current = clearTimer
    armRef.current = armTimer
    armTimer()
    return () => clearTimer()
  }, [toast.id])

  return (
    <div
      className="pointer-events-auto w-full max-w-xs rounded-xl border border-strong bg-surface/95 p-3 shadow-2xl backdrop-blur-md"
      onMouseEnter={() => {
        hoveringRef.current = true
        if (timerRef.current != null) {
          remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedRef.current))
          clearRef.current()
        }
      }}
      onMouseLeave={() => {
        hoveringRef.current = false
        if (remainingRef.current <= 0) remainingRef.current = 1000
        armRef.current()
      }}
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-xs font-semibold text-white">{toast.title}</span>
            <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] ${toast.badge}`}>CashBoard</span>
          </div>
          {toast.message ? <div className="mt-1 text-[11px] leading-snug text-[#94a3b8]">{toast.message}</div> : null}
        </div>
        {toast.onUndo ? (
          <button
            type="button"
            aria-label="Undo"
            title="Undo"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-accent-orange hover:bg-accent-orange/15"
            onClick={() => {
              const undo = toast.onUndo
              dismissToast(toast.id)
              undo?.()
            }}
          >
            <Undo2 className="h-3.5 w-3.5" strokeWidth={2.25} />
          </button>
        ) : null}
      </div>
    </div>
  )
}

export function Toasts() {
  const { toasts, dismissToast } = useOs()
  const path = useLocation().pathname
  const onTx = path === "/transactions"
  const onLogin = path === "/" || path === "/login"
  return (
    <div
      className={cn(
        "pointer-events-none fixed right-5 z-[70] flex flex-col gap-2",
        onTx ? "bottom-[9.5rem] lg:bottom-24" : onLogin ? "bottom-5" : "bottom-24 lg:bottom-5"
      )}
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} dismissToast={dismissToast} />
      ))}
    </div>
  )
}
