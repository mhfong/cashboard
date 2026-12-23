import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { cn } from "@/lib/utils.ts"
import { suggestTransactionsByDescription, type TransactionSuggestion } from "@/os/logic.ts"
import type { Transaction } from "@/os/types.ts"

type PopoverPosition = {
  left: number
  top: number
  width: number
  maxHeight: number
}

const VIEWPORT_MARGIN = 12
const POPOVER_GAP = 6
const MIN_BELOW_SPACE = 140

/** Description input with a live portal preview of existing descriptions and occurrence counts. */
export function DescriptionSuggestInput({
  value,
  transactions,
  placeholder = "e.g., Specialty Coffee or Salary",
  onChange,
  onSelectSuggestion,
  renderDetail,
  filterSuggestion,
}: {
  value: string
  transactions: Transaction[]
  placeholder?: string
  onChange: (next: string) => void
  onSelectSuggestion?: (suggestion: TransactionSuggestion) => void
  renderDetail?: (suggestion: TransactionSuggestion) => string
  filterSuggestion?: (suggestion: TransactionSuggestion) => boolean
}) {
  const [open, setOpen] = useState(false)
  const [highlightIdx, setHighlightIdx] = useState(-1)
  const [pos, setPos] = useState<PopoverPosition | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const suggestions = useMemo(() => {
    const raw = suggestTransactionsByDescription(transactions, value, filterSuggestion ? 50 : 6)
    return filterSuggestion ? raw.filter(filterSuggestion).slice(0, 6) : raw
  }, [filterSuggestion, transactions, value])
  const showMenu = open && suggestions.length > 0

  const updatePosition = useCallback(() => {
    const input = inputRef.current
    if (!input) return
    const vv = window.visualViewport
    const vw = vv?.width || window.innerWidth || 1024
    const vh = vv?.height || window.innerHeight || 768
    const vvTop = vv?.offsetTop ?? 0
    const vvLeft = vv?.offsetLeft ?? 0
    const rect = input.getBoundingClientRect()
    const hasRect = rect.width > 0 || rect.height > 0
    const width = hasRect ? Math.min(vw - VIEWPORT_MARGIN * 2, Math.max(rect.width, 240)) : 320
    const left = hasRect
      ? Math.min(
          Math.max(vvLeft + VIEWPORT_MARGIN, rect.left),
          Math.max(vvLeft + VIEWPORT_MARGIN, vvLeft + vw - width - VIEWPORT_MARGIN)
        )
      : vvLeft + VIEWPORT_MARGIN
    const spaceBelow = hasRect
      ? Math.max(0, vvTop + vh - rect.bottom - POPOVER_GAP - VIEWPORT_MARGIN)
      : vh - VIEWPORT_MARGIN * 2
    const spaceAbove = hasRect
      ? Math.max(0, rect.top - vvTop - POPOVER_GAP - VIEWPORT_MARGIN)
      : vh - VIEWPORT_MARGIN * 2
    const naturalHeight = menuRef.current?.scrollHeight || suggestions.length * 32 + 12
    const openTop =
      hasRect &&
      spaceBelow < naturalHeight &&
      spaceBelow < MIN_BELOW_SPACE &&
      spaceAbove > spaceBelow
    const maxHeight = Math.max(100, Math.floor(openTop ? spaceAbove : spaceBelow))
    const menuHeight = Math.min(naturalHeight, maxHeight)
    const top = hasRect
      ? openTop
        ? Math.max(vvTop + VIEWPORT_MARGIN, rect.top - POPOVER_GAP - menuHeight)
        : Math.max(vvTop + VIEWPORT_MARGIN, rect.bottom + POPOVER_GAP)
      : vvTop + VIEWPORT_MARGIN

    setPos({
      left,
      top,
      width,
      maxHeight,
    })
  }, [suggestions.length])

  useLayoutEffect(() => {
    if (!showMenu) return
    updatePosition()
    const raf = window.requestAnimationFrame(updatePosition)
    const vv = window.visualViewport
    window.addEventListener("scroll", updatePosition, true)
    window.addEventListener("resize", updatePosition)
    vv?.addEventListener("resize", updatePosition)
    vv?.addEventListener("scroll", updatePosition)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener("scroll", updatePosition, true)
      window.removeEventListener("resize", updatePosition)
      vv?.removeEventListener("resize", updatePosition)
      vv?.removeEventListener("scroll", updatePosition)
    }
  }, [showMenu, updatePosition])

  useEffect(() => {
    if (!showMenu) return
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node
      if (inputRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
      setHighlightIdx(-1)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation()
        setOpen(false)
        setHighlightIdx(-1)
      }
    }
    document.addEventListener("mousedown", onPointerDown)
    window.addEventListener("keydown", onKeyDown, true)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      window.removeEventListener("keydown", onKeyDown, true)
    }
  }, [showMenu])

  function pickSuggestion(item: TransactionSuggestion) {
    onChange(item.description)
    onSelectSuggestion?.(item)
    setOpen(false)
    setHighlightIdx(-1)
  }

  const menuElement = showMenu ? (
    <div
      ref={menuRef}
      role="listbox"
      aria-label="Matching descriptions"
      onClick={(e) => e.stopPropagation()}
      style={
        pos
          ? {
              left: pos.left,
              top: pos.top,
              width: pos.width,
              maxHeight: pos.maxHeight,
            }
          : undefined
      }
      className="fixed z-[60] overflow-y-auto rounded-xl border border-strong bg-surface p-1 shadow-2xl"
    >
      {suggestions.map((item, idx) => {
        const active = idx === highlightIdx
        const detail = renderDetail?.(item)
        return (
          <button
            key={item.description.toLowerCase()}
            type="button"
            role="option"
            aria-selected={active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pickSuggestion(item)}
            className={cn(
              "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors",
              active ? "bg-elevated" : "hover:bg-elevated/70"
            )}
          >
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium text-ink">{item.description}</span>
              {detail ? (
                <span className="block truncate font-mono text-[10px] text-ink-secondary">{detail}</span>
              ) : null}
            </span>
            <span className="shrink-0 font-mono text-[10px] whitespace-nowrap text-ink-secondary tabular-nums">
              {item.count} {item.count === 1 ? "time" : "times"}
            </span>
          </button>
        )
      })}
    </div>
  ) : null

  return (
    <label className="mb-1 block font-medium text-ink-secondary">
      Description
      <input
        ref={inputRef}
        required
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onFocus={() => {
          if (value.trim()) setOpen(true)
        }}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
          setHighlightIdx(-1)
        }}
        onKeyDown={(e) => {
          if (!showMenu) return
          if (e.key === "ArrowDown") {
            e.preventDefault()
            setHighlightIdx((prev) => (prev + 1) % suggestions.length)
          } else if (e.key === "ArrowUp") {
            e.preventDefault()
            setHighlightIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1))
          } else if (e.key === "Enter" && highlightIdx >= 0) {
            const picked = suggestions[highlightIdx]
            if (!picked) return
            e.preventDefault()
            pickSuggestion(picked)
          } else if (e.key === "Tab") {
            setOpen(false)
            setHighlightIdx(-1)
          }
        }}
        className="mt-1 w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-xs text-ink placeholder-ink-subtle placeholder:text-xs focus:border-strong focus:outline-none"
      />
      {menuElement && typeof document !== "undefined" ? createPortal(menuElement, document.body) : null}
    </label>
  )
}
