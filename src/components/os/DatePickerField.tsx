import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Calendar } from "lucide-react"
import { cn } from "@/lib/utils.ts"
import { formatMonthYear, parseIsoDate, toIsoDate } from "@/os/format.ts"

type PopoverPos = {
  left: number
  top?: number
  bottom?: number
}

const MARGIN = 12
const GAP = 6
const WIDTH = 264

/** Dark-themed date input with a floating portal calendar matching CashBoard's theme. */
export function DatePickerField({
  value,
  todayISO,
  onChange,
}: {
  value: string
  todayISO: string
  onChange: (iso: string) => void
}) {
  const initial = parseIsoDate(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayISO)
  const [open, setOpen] = useState(false)
  const [viewYear, setViewYear] = useState(initial.getFullYear())
  const [viewMonth, setViewMonth] = useState(initial.getMonth())
  const [pos, setPos] = useState<PopoverPos | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  function openCalendar() {
    const base = parseIsoDate(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayISO)
    setViewYear(base.getFullYear())
    setViewMonth(base.getMonth())
    setOpen(true)
  }

  const updatePos = useCallback(() => {
    const el = wrapRef.current
    if (!el) return
    const vw = window.innerWidth || 1024
    const vh = window.innerHeight || 768
    const rect = el.getBoundingClientRect()
    const hasRect = rect.width > 0 || rect.height > 0
    const left = hasRect
      ? Math.min(Math.max(MARGIN, rect.left), Math.max(MARGIN, vw - WIDTH - MARGIN))
      : MARGIN
    const estH = menuRef.current?.offsetHeight || 280
    const spaceBelow = hasRect ? vh - rect.bottom - GAP - MARGIN : 300
    const spaceAbove = hasRect ? rect.top - GAP - MARGIN : 0
    const openTop = spaceBelow < estH && spaceAbove > spaceBelow

    setPos(
      openTop
        ? { left, bottom: hasRect ? Math.max(MARGIN, vh - rect.top + GAP) : MARGIN }
        : { left, top: hasRect ? Math.max(MARGIN, rect.bottom + GAP) : MARGIN }
    )
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    updatePos()
    const raf = window.requestAnimationFrame(updatePos)
    window.addEventListener("scroll", updatePos, true)
    window.addEventListener("resize", updatePos)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener("scroll", updatePos, true)
      window.removeEventListener("resize", updatePos)
    }
  }, [open, updatePos])

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node
      if (wrapRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation()
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", onPointerDown)
    window.addEventListener("keydown", onKeyDown, true)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      window.removeEventListener("keydown", onKeyDown, true)
    }
  }, [open])

  const first = new Date(viewYear, viewMonth, 1)
  const pad = first.getDay()
  const dim = new Date(viewYear, viewMonth + 1, 0).getDate()
  const cells: (number | null)[] = [...Array(pad).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)]

  const calendarElement = open ? (
    <div
      ref={menuRef}
      role="dialog"
      aria-label="Select Transaction Date"
      onClick={(e) => e.stopPropagation()}
      style={pos ? { left: pos.left, top: pos.top, bottom: pos.bottom, width: WIDTH } : { width: WIDTH }}
      className="fixed z-[60] space-y-2.5 rounded-xl border border-strong bg-surface p-3 shadow-2xl"
    >
      <div className="flex items-center justify-between gap-1 border-b border-subtle pb-2 font-mono text-xs">
        <button
          type="button"
          aria-label="Previous Month"
          className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2 py-1 text-white hover:border-strong"
          onClick={() => {
            const d = new Date(viewYear, viewMonth - 1, 1)
            setViewYear(d.getFullYear())
            setViewMonth(d.getMonth())
          }}
        >
          ‹
        </button>
        <span className="font-semibold text-white">{formatMonthYear(viewYear, viewMonth)}</span>
        <button
          type="button"
          aria-label="Next Month"
          className="cursor-pointer rounded-lg border border-subtle bg-elevated px-2 py-1 text-white hover:border-strong"
          onClick={() => {
            const d = new Date(viewYear, viewMonth + 1, 1)
            setViewYear(d.getFullYear())
            setViewMonth(d.getMonth())
          }}
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 text-center font-mono text-[10px] tracking-wider text-[#64748b] uppercase">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1 font-mono text-[11px]">
        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} />
          const iso = toIsoDate(new Date(viewYear, viewMonth, day))
          const isSelected = iso === value
          const isToday = iso === todayISO
          return (
            <button
              key={iso}
              type="button"
              onClick={() => {
                onChange(iso)
                setOpen(false)
              }}
              className={cn(
                "h-8 cursor-pointer rounded-md transition-colors",
                isSelected
                  ? "bg-accent-orange font-semibold text-[#13151a] shadow-[0_0_10px_rgba(229,153,96,0.3)]"
                  : isToday
                    ? "text-accent-blue hover:bg-elevated"
                    : "text-[#94a3b8] hover:bg-elevated hover:text-white"
              )}
            >
              {day}
            </button>
          )
        })}
      </div>
      <div className="flex items-center justify-end gap-1.5 border-t border-subtle pt-2 font-mono text-[11px]">
        <button
          type="button"
          className="cursor-pointer rounded-md border border-subtle bg-elevated px-2 py-0.5 text-accent-orange hover:border-strong"
          onClick={() => {
            onChange(todayISO)
            setOpen(false)
          }}
        >
          Today
        </button>
      </div>
    </div>
  ) : null

  return (
    <label className="mb-1 block font-medium text-[#94a3b8]">
      Date
      <div ref={wrapRef} className="relative mt-1 flex items-center rounded-lg border border-subtle bg-canvas focus-within:border-strong">
        <input
          required
          type="text"
          inputMode="numeric"
          pattern="\d{4}-\d{2}-\d{2}"
          placeholder="YYYY-MM-DD"
          value={value}
          onFocus={() => openCalendar()}
          onChange={(e) => {
            const next = e.target.value
            onChange(next)
            if (/^\d{4}-\d{2}-\d{2}$/.test(next)) {
              const dt = parseIsoDate(next)
              setViewYear(dt.getFullYear())
              setViewMonth(dt.getMonth())
            }
          }}
          className="w-full bg-transparent py-2 pr-8 pl-3 font-mono text-xs text-white placeholder-[#64748b] placeholder:text-xs focus:outline-none"
        />
        <button
          type="button"
          aria-label="Toggle calendar"
          onClick={() => (open ? setOpen(false) : openCalendar())}
          className="absolute right-2 cursor-pointer rounded p-1 text-accent-orange hover:bg-elevated"
        >
          <Calendar className="h-3.5 w-3.5" />
        </button>
      </div>
      {calendarElement && typeof document !== "undefined" ? createPortal(calendarElement, document.body) : null}
    </label>
  )
}
