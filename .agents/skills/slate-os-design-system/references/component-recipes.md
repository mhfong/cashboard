# Component Recipes (React + TypeScript + Framer Motion)

Minimal, self-contained scaffolds for Slate OS's signature interactive primitives. Adapt imports (`cn`, icons) to your project.

---

## 1. `CycleToggle` — Spring-Animated Segmented Pill

Uses Framer Motion `layoutId` so the active `#232732` pill glides smoothly between segments while respecting `prefers-reduced-motion`.

```tsx
import { useId } from "react"
import { motion, useReducedMotion } from "framer-motion"

export type CycleOption<T extends string> = {
  value: T
  label: string
  toneClass?: string
}

export function CycleToggle<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  className = "",
}: {
  value: T
  options: readonly CycleOption<T>[]
  onChange: (next: T) => void
  ariaLabel: string
  className?: string
}) {
  const pillId = useId()
  const reduce = useReducedMotion()

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`inline-flex shrink-0 items-center rounded-lg border border-subtle bg-canvas p-0.5 text-[11px] font-medium ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={`relative cursor-pointer rounded-md px-2.5 py-1 whitespace-nowrap transition-colors ${
              active ? (opt.toneClass ?? "font-semibold text-white") : "text-[#94a3b8] hover:text-white"
            }`}
          >
            {active ? (
              <motion.span
                layoutId={pillId}
                transition={
                  reduce
                    ? { duration: 0.08 }
                    : { type: "spring", stiffness: 520, damping: 36, mass: 0.7 }
                }
                className="pointer-events-none absolute inset-0 rounded-md bg-elevated shadow-sm"
              />
            ) : null}
            <span className="relative z-10">{opt.label}</span>
          </button>
        )
      })}
    </div>
  )
}
```

---

## 2. `useCountUp` — 760ms Cubic Ease-Out Metric Counter

```ts
import { useEffect, useState } from "react"

export function useCountUp(target: number, duration = 760): number {
  const [value, setValue] = useState(target)

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reduced || duration <= 0) {
      setValue(target)
      return
    }
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setValue(target * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])

  return value
}
```

---

## 3. `KpiCard` Scaffold

```tsx
export function KpiCard({
  label,
  valueText,
  valueClass = "text-white",
  badgeClass,
  icon,
  footerLeft,
  deltaPct,
  deltaPositive,
  delaySec = 0.08,
}: {
  label: string
  valueText: string
  valueClass?: string
  badgeClass: string
  icon: React.ReactNode
  footerLeft: string
  deltaPct: string
  deltaPositive: boolean
  delaySec?: number
}) {
  return (
    <div
      className="init-reveal saas-card kpi-card flex h-full min-h-[126px] flex-col justify-between p-3.5 sm:min-h-[138px] sm:p-5"
      style={{ animationDelay: `${delaySec}s` }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium text-[#94a3b8] sm:text-xs">
          {label}
        </span>
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-8 sm:w-8 ${badgeClass}`}>
          {icon}
        </span>
      </div>
      <div className="mt-3 sm:mt-4">
        <div className={`font-mono text-lg leading-none font-semibold tracking-tight tabular-nums sm:text-2xl lg:text-[26px] ${valueClass}`}>
          {valueText}
        </div>
        <div className="mt-2.5 flex items-center gap-1.5 sm:mt-3">
          <span className="truncate font-mono text-[10px] text-[#94a3b8] tabular-nums">
            {footerLeft}
          </span>
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums sm:px-2 sm:text-[11px] ${
              deltaPositive ? "badge-green" : "badge-red"
            }`}
          >
            {deltaPositive ? "▲" : "▼"} {deltaPct}
          </span>
        </div>
      </div>
    </div>
  )
}
```

---

## 4. `smoothCurvePath` — Catmull-Rom Cubic Bezier SVG Spline

Used by both the Monthly Combo Chart income curve and Savings Projection scenarios.

```ts
export function smoothCurvePath(pts: readonly { x: number; y: number }[]): string {
  if (!pts.length) return ""
  if (pts.length === 1) return `M ${pts[0]!.x} ${pts[0]!.y}`
  let d = `M ${pts[0]!.x} ${pts[0]!.y}`
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)]!
    const p1 = pts[i]!
    const p2 = pts[i + 1]!
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!
    const cp1x = +(p1.x + (p2.x - p0.x) / 6).toFixed(1)
    const cp1y = +(p1.y + (p2.y - p0.y) / 6).toFixed(1)
    const cp2x = +(p2.x - (p3.x - p1.x) / 6).toFixed(1)
    const cp2y = +(p2.y - (p3.y - p1.y) / 6).toFixed(1)
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`
  }
  return d
}
```

---

## 5. Quarter-Circle Radial FAB Math

Positions `N` circular `.fab-item-btn` nodes evenly along a `90°` up-left arc of radius `124px` with `30ms` stagger:

```ts
export function radialFabStyle(
  index: number,
  total: number,
  color: string,
  border: string,
  activeBg: string,
  glow: string,
  radius = 124
): React.CSSProperties {
  const angleDeg = total > 1 ? (90 / (total - 1)) * index : 45
  const rad = (angleDeg * Math.PI) / 180
  const tx = `${Math.round(-radius * Math.cos(rad))}px`
  const ty = `${Math.round(-radius * Math.sin(rad))}px`
  return {
    ["--tx" as string]: tx,
    ["--ty" as string]: ty,
    ["--fab-delay" as string]: `${index * 30}ms`,
    ["--fab-color" as string]: color,
    ["--fab-border" as string]: border,
    ["--fab-active-bg" as string]: activeBg,
    ["--fab-glow" as string]: glow,
  }
}
```

---

## 6. Safe Modal Shell (`useBackdropClose`)

Prevents accidental modal dismissal when a user drags to highlight text inside an input and releases outside the card.

```tsx
import { useRef } from "react"

export function useBackdropClose(onClose: () => void) {
  const startedOnBackdrop = useRef(false)
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      startedOnBackdrop.current = e.target === e.currentTarget
    },
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      if (startedOnBackdrop.current && e.target === e.currentTarget) {
        onClose()
      }
      startedOnBackdrop.current = false
    },
  }
}
```

---

## 7. Hover-Pausing Spring Toast Stack

```tsx
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"

export type ToastItem = {
  id: string
  title: string
  detail: string
  badgeClass: string
  onUndo?: () => void
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[]
  onDismiss: (id: string) => void
}) {
  const reduce = useReducedMotion()
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed top-[74px] right-5 z-[70] flex w-[min(360px,calc(100vw-2rem))] flex-col-reverse gap-2"
    >
      <AnimatePresence initial={false}>
        {toasts.slice(-4).map((t) => (
          <motion.div
            key={t.id}
            layout={!reduce}
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: 48, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: 32, scale: 0.96, transition: { duration: 0.18 } }}
            transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
            className="pointer-events-auto flex items-start justify-between gap-3 rounded-xl border border-strong bg-surface/95 p-3 shadow-2xl backdrop-blur-md"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${t.badgeClass}`}>
                  {t.title}
                </span>
              </div>
              <p className="mt-1 truncate text-xs text-[#cbd5e1]">{t.detail}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {t.onUndo ? (
                <button
                  type="button"
                  onClick={t.onUndo}
                  className="rounded-md border border-subtle bg-elevated px-2 py-1 font-mono text-[10px] font-semibold text-accent-orange hover:border-strong"
                >
                  Undo
                </button>
              ) : null}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => onDismiss(t.id)}
                className="font-mono text-xs text-[#64748b] hover:text-white"
              >
                ✕
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
```
