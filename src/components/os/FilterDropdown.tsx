import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { motion, useReducedMotion } from "framer-motion"
import { Check, ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils.ts"

export type DropdownOption = {
  value: string
  label: string
}

type MenuPosition = {
  left: number
  minWidth: number
  maxWidth: number
  maxHeight: number
  openTop: boolean
  top?: number
  bottom?: number
}

const VIEWPORT_MARGIN = 12
const MENU_GAP = 6

/** Dark-themed custom dropdown menu matching CashBoard's surface, border, and font styles. */
export function FilterDropdown({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder,
  highlightNonDefault = true,
  menuAlign = "left",
  menuPlacement = "bottom",
  className,
  buttonClassName,
  menuClassName,
  activeToneClass = "border-accent-blue/40 bg-elevated/70 font-semibold text-accent-blue",
}: {
  value: string
  options: readonly DropdownOption[]
  onChange: (next: string) => void
  ariaLabel: string
  placeholder?: string
  highlightNonDefault?: boolean
  menuAlign?: "left" | "right"
  menuPlacement?: "bottom" | "top"
  className?: string
  buttonClassName?: string
  menuClassName?: string
  activeToneClass?: string
}) {
  const [open, setOpen] = useState(false)
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const typeBufferRef = useRef("")
  const typeTimerRef = useRef<number | null>(null)
  const reduce = useReducedMotion()
  const selected = options.find((opt) => opt.value === value)
  const displayLabel = selected?.label ?? (value || placeholder || "")
  const isDefault = !highlightNonDefault || !options[0] || value === options[0].value
  const compactRows = options.length > 10

  const scrollOptionIntoView = useCallback((targetValue: string) => {
    window.requestAnimationFrame(() => {
      const container = menuRef.current
      if (!container) return
      const btns = container.querySelectorAll<HTMLButtonElement>('[role="option"]')
      const idx = options.findIndex((opt) => opt.value === targetValue)
      const el = idx >= 0 ? btns[idx] : null
      el?.scrollIntoView?.({ block: "nearest" })
    })
  }, [options])

  const selectByTypeahead = useCallback((rawKey: string): boolean => {
    if (!options.length) return false
    const key = rawKey.toLowerCase()
    if (key === " " && !typeBufferRef.current) return false
    if (typeTimerRef.current) window.clearTimeout(typeTimerRef.current)
    typeTimerRef.current = window.setTimeout(() => {
      typeBufferRef.current = ""
    }, 650)

    const prevBuffer = typeBufferRef.current
    const isRepeatSingle = prevBuffer.length === 1 && prevBuffer === key
    const search = isRepeatSingle ? key : `${prevBuffer}${key}`
    typeBufferRef.current = isRepeatSingle ? key : search

    const currentIdx = options.findIndex((opt) => opt.value === value)
    const startIdx = isRepeatSingle
      ? (currentIdx + 1) % options.length
      : search.length === 1
        ? (currentIdx + 1) % options.length
        : Math.max(0, currentIdx)

    const findMatch = (needle: string, from: number) => {
      for (let offset = 0; offset < options.length; offset += 1) {
        const opt = options[(from + offset) % options.length]
        if (opt && opt.label.trim().toLowerCase().startsWith(needle)) {
          return opt
        }
      }
      return undefined
    }

    let match = findMatch(search, startIdx)
    if (!match && search.length > 1) {
      typeBufferRef.current = key
      match = findMatch(key, (currentIdx + 1) % options.length)
    }
    if (!match) return false
    if (match.value !== value) onChange(match.value)
    if (open) scrollOptionIntoView(match.value)
    return true
  }, [onChange, open, options, scrollOptionIntoView, value])

  useEffect(() => () => {
    if (typeTimerRef.current) window.clearTimeout(typeTimerRef.current)
  }, [])

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current
    if (!btn) return
    const vw = window.innerWidth || 1024
    const vh = window.innerHeight || 768
    const rect = btn.getBoundingClientRect()
    const hasRect = rect.width > 0 || rect.height > 0
    const maxWidth = Math.max(172, vw - VIEWPORT_MARGIN * 2)
    const minWidth = hasRect ? Math.min(maxWidth, Math.max(rect.width, 172)) : 172
    const spaceBelow = hasRect ? Math.max(0, vh - rect.bottom - MENU_GAP - VIEWPORT_MARGIN) : vh - VIEWPORT_MARGIN * 2
    const spaceAbove = hasRect ? Math.max(0, rect.top - MENU_GAP - VIEWPORT_MARGIN) : vh - VIEWPORT_MARGIN * 2
    const rowEst = compactRows ? 25 : 29
    const naturalHeight = menuRef.current?.scrollHeight || options.length * rowEst + 10

    const preferTop = menuPlacement === "top"
    const prefAvail = preferTop ? spaceAbove : spaceBelow
    const altAvail = preferTop ? spaceBelow : spaceAbove
    const openTop =
      prefAvail >= naturalHeight
        ? preferTop
        : altAvail >= naturalHeight
          ? !preferTop
          : altAvail > prefAvail
            ? !preferTop
            : preferTop

    const maxHeight = Math.max(120, Math.floor(openTop ? spaceAbove : spaceBelow))
    const left = hasRect
      ? Math.min(
          Math.max(VIEWPORT_MARGIN, menuAlign === "right" ? rect.right - minWidth : rect.left),
          Math.max(VIEWPORT_MARGIN, vw - minWidth - VIEWPORT_MARGIN)
        )
      : VIEWPORT_MARGIN

    setMenuPos(
      openTop
        ? {
            left,
            minWidth,
            maxWidth,
            maxHeight,
            openTop: true,
            bottom: hasRect ? Math.max(VIEWPORT_MARGIN, vh - rect.top + MENU_GAP) : VIEWPORT_MARGIN,
          }
        : {
            left,
            minWidth,
            maxWidth,
            maxHeight,
            openTop: false,
            top: hasRect ? Math.max(VIEWPORT_MARGIN, rect.bottom + MENU_GAP) : VIEWPORT_MARGIN,
          }
    )
  }, [compactRows, menuAlign, menuPlacement, options.length])

  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
    const raf = window.requestAnimationFrame(updatePosition)
    window.addEventListener("scroll", updatePosition, true)
    window.addEventListener("resize", updatePosition)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener("scroll", updatePosition, true)
      window.removeEventListener("resize", updatePosition)
    }
  }, [open, updatePosition])

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    function stepOption(delta: 1 | -1) {
      if (!options.length) return
      const idx = options.findIndex((opt) => opt.value === value)
      const nextIdx =
        idx < 0
          ? delta > 0
            ? 0
            : options.length - 1
          : (idx + delta + options.length) % options.length
      const next = options[nextIdx]
      if (!next) return
      if (next.value !== value) onChange(next.value)
      scrollOptionIntoView(next.value)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation()
        setOpen(false)
        buttonRef.current?.focus()
        return
      }
      if (event.key === "Tab") {
        setOpen(false)
        return
      }
      if (event.key === "Enter") {
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
        buttonRef.current?.focus()
        return
      }
      if (event.key === "ArrowDown") {
        event.preventDefault()
        stepOption(1)
        return
      }
      if (event.key === "ArrowUp") {
        event.preventDefault()
        stepOption(-1)
        return
      }
      if (event.key === "Home" && options[0]) {
        event.preventDefault()
        if (options[0].value !== value) onChange(options[0].value)
        scrollOptionIntoView(options[0].value)
        return
      }
      if (event.key === "End" && options.length > 0) {
        const last = options[options.length - 1]!
        event.preventDefault()
        if (last.value !== value) onChange(last.value)
        scrollOptionIntoView(last.value)
        return
      }
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const target = event.target as HTMLElement | null
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return
        if (selectByTypeahead(event.key)) {
          event.preventDefault()
        }
      }
    }
    document.addEventListener("mousedown", onPointerDown)
    window.addEventListener("keydown", onKeyDown, true)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      window.removeEventListener("keydown", onKeyDown, true)
    }
  }, [onChange, open, options, scrollOptionIntoView, selectByTypeahead, value])

  const openTop = menuPos?.openTop ?? menuPlacement === "top"
  const menuElement = open ? (
    <motion.div
      ref={menuRef}
      role="listbox"
      aria-label={ariaLabel}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: openTop ? 4 : -4, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={reduce ? { duration: 0.08 } : { duration: 0.14, ease: "easeOut" }}
      onClick={(e) => e.stopPropagation()}
      style={
        menuPos
          ? {
              left: menuPos.left,
              top: menuPos.top,
              bottom: menuPos.bottom,
              minWidth: menuPos.minWidth,
              maxWidth: menuPos.maxWidth,
              maxHeight: menuPos.maxHeight,
            }
          : undefined
      }
      className={cn(
        "fixed z-[60] overflow-y-auto rounded-xl border border-strong bg-surface p-1 shadow-2xl",
        menuClassName
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value
        const isFirstDefault = highlightNonDefault && options[0] && opt.value === options[0].value
        return (
          <button
            key={opt.value}
            type="button"
            role="option"
            aria-selected={active}
            onClick={() => {
              onChange(opt.value)
              setOpen(false)
            }}
            className={cn(
              "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 text-left text-[11px] transition-colors",
              compactRows ? "py-1" : "py-1.5",
              active
                ? isFirstDefault || !highlightNonDefault
                  ? "bg-elevated font-semibold text-ink"
                  : "bg-elevated font-semibold text-accent-blue"
                : "text-ink-secondary hover:bg-elevated/60 hover:text-ink"
            )}
          >
            <span className="truncate">{opt.label}</span>
            {active ? <Check className="h-3 w-3 shrink-0" /> : null}
          </button>
        )
      })}
    </motion.div>
  ) : null

  return (
    <div ref={rootRef} className={cn("relative shrink-0", className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${ariaLabel}: ${displayLabel}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => {
          if (open) return
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault()
            setOpen(true)
            return
          }
          if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
            if (selectByTypeahead(event.key)) {
              event.preventDefault()
            }
          }
        }}
        className={cn(
          "inline-flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors hover:border-strong focus:border-strong focus:outline-none",
          isDefault ? "border-subtle bg-canvas text-ink-secondary hover:text-ink" : activeToneClass,
          buttonClassName
        )}
      >
        <span className={cn("truncate whitespace-nowrap", !selected && placeholder && "text-ink-subtle")}>
          {displayLabel}
        </span>
        <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-ink-subtle transition-transform duration-150", open && "rotate-180")} />
      </button>
      {menuElement && typeof document !== "undefined" ? createPortal(menuElement, document.body) : null}
    </div>
  )
}
