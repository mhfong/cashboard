import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"

type TooltipPos = {
  left: number
  top?: number
  bottom?: number
}

const MARGIN = 12
const GAP = 8
const WIDTH = 224

/** Floating dark-themed preview window showing the main reason heading and bullet points for disabled buttons. */
export function DisabledPreviewTooltip({
  disabled,
  heading,
  reasons,
  children,
}: {
  disabled: boolean
  heading: string
  reasons: readonly string[]
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<TooltipPos | null>(null)
  const triggerRef = useRef<HTMLSpanElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)

  const updatePos = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const vw = window.innerWidth || 1024
    const vh = window.innerHeight || 768
    const rect = el.getBoundingClientRect()
    const hasRect = rect.width > 0 || rect.height > 0
    const cardW = Math.min(WIDTH, vw - MARGIN * 2)
    const left = hasRect
      ? Math.min(Math.max(MARGIN, rect.right - cardW), Math.max(MARGIN, vw - cardW - MARGIN))
      : MARGIN
    const estH = cardRef.current?.offsetHeight || 76
    const spaceBelow = hasRect ? vh - rect.bottom - GAP - MARGIN : 200
    const spaceAbove = hasRect ? rect.top - GAP - MARGIN : 0
    const openTop = spaceBelow < estH && spaceAbove > spaceBelow

    setPos(
      openTop
        ? { left, bottom: hasRect ? Math.max(MARGIN, vh - rect.top + GAP) : MARGIN }
        : { left, top: hasRect ? Math.max(MARGIN, rect.bottom + GAP) : MARGIN }
    )
  }, [])

  useLayoutEffect(() => {
    if (!disabled || !open) return
    updatePos()
    const raf = window.requestAnimationFrame(updatePos)
    window.addEventListener("scroll", updatePos, true)
    window.addEventListener("resize", updatePos)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener("scroll", updatePos, true)
      window.removeEventListener("resize", updatePos)
    }
  }, [disabled, open, updatePos])

  if (!disabled || reasons.length === 0) return <>{children}</>

  const preview = open ? (
    <div
      ref={cardRef}
      role="tooltip"
      style={pos ? { left: pos.left, top: pos.top, bottom: pos.bottom, width: WIDTH } : { width: WIDTH }}
      className="pointer-events-none fixed z-[60] max-w-[calc(100vw-24px)] rounded-xl border border-strong bg-surface p-2.5 shadow-2xl"
    >
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-amber" />
        <span>{heading}</span>
      </div>
      <ul className="mt-1 space-y-0.5 text-[11px] leading-snug text-[#cbd5e1]">
        {reasons.map((reason) => (
          <li key={reason} className="flex items-start gap-1.5">
            <span className="text-[#64748b]">•</span>
            <span>{reason}</span>
          </li>
        ))}
      </ul>
    </div>
  ) : null

  return (
    <span
      ref={triggerRef}
      tabIndex={0}
      className="inline-flex focus:outline-none"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
      {preview && typeof document !== "undefined" ? createPortal(preview, document.body) : null}
    </span>
  )
}
