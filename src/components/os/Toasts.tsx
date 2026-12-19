import { useEffect, useRef } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Undo2, X } from "lucide-react"
import { useOs } from "@/os/store.tsx"
import type { Toast } from "@/os/types.ts"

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
  const reduce = useReducedMotion()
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
    <motion.div
      layout={!reduce}
      initial={reduce ? { opacity: 0 } : { opacity: 0, x: 48, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={reduce ? undefined : { opacity: 0, x: 32, scale: 0.96, transition: { duration: 0.18 } }}
      transition={reduce ? { duration: 0.12 } : { type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
      className="pointer-events-auto w-full max-w-xs rounded-xl border border-strong/80 bg-gradient-to-br from-[#232836]/95 via-[#1b1f29]/95 to-[#151821]/98 p-3 shadow-2xl ring-1 ring-white/[0.06] backdrop-blur-md"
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
        <div className="flex shrink-0 items-center gap-0.5">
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
          <button
            type="button"
            aria-label="Dismiss notice"
            title="Dismiss"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#7c8ea6] transition-colors hover:bg-elevated hover:text-white"
            onClick={() => dismissToast(toast.id)}
          >
            <X className="h-3.5 w-3.5" strokeWidth={2.1} />
          </button>
        </div>
      </div>
    </motion.div>
  )
}

export function Toasts() {
  const { toasts, dismissToast } = useOs()
  return (
    <div
      className="pointer-events-none fixed top-[74px] right-5 z-[70] flex flex-col-reverse gap-2"
      aria-label="Notices"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} dismissToast={dismissToast} />
        ))}
      </AnimatePresence>
    </div>
  )
}
