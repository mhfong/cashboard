import { useId } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils.ts"

export type CycleToggleOption<T extends string> = {
  value: T
  label: string
  toneClass?: string
}

/**
 * Segmented toggle control showing every option inside one fixed pill.
 * With 2 options, clicking anywhere cycles between them; with >2 options, each option is directly clickable.
 */
export function CycleToggle<T extends string>({
  value,
  options,
  onChange,
  prefix,
  ariaLabel,
  title,
  className,
}: {
  value: T
  options: readonly CycleToggleOption<T>[]
  onChange: (next: T) => void
  prefix?: string
  ariaLabel?: string
  title?: string
  className?: string
}) {
  const pillId = useId()
  const reduce = useReducedMotion()
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value)
  )
  const current = options[index] ?? options[0]
  const next = options[(index + 1) % Math.max(1, options.length)] ?? current
  if (!current || !next) return null

  const renderOptionContent = (option: CycleToggleOption<T>, active: boolean) => (
    <>
      {active ? (
        <motion.span
          layoutId={`cycle-pill-${pillId}`}
          aria-hidden="true"
          transition={reduce ? { duration: 0.1 } : { type: "spring", stiffness: 520, damping: 36, mass: 0.7 }}
          className="absolute inset-0 rounded-md bg-gradient-to-b from-[#313749] to-[#222634] ring-1 ring-white/[0.08] shadow-xs"
        />
      ) : null}
      <span
        className={cn(
          "relative z-10 transition-colors duration-150",
          active ? (option.toneClass ?? "font-semibold text-white") : "text-[#64748b]"
        )}
      >
        {option.label}
      </span>
    </>
  )

  if (options.length > 2) {
    return (
      <div
        role="group"
        aria-label={ariaLabel ? `${ariaLabel}: ${current.label}` : undefined}
        className={cn(
          "relative inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-subtle bg-canvas p-0.5 text-[11px] font-medium",
          className
        )}
      >
        {prefix ? (
          <span className="px-1.5 font-mono text-[10px] tracking-wider text-[#64748b] uppercase">{prefix}</span>
        ) : null}
        {options.map((option) => {
          const active = option.value === current.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              title={title ?? `Switch to ${option.label}`}
              onClick={() => onChange(option.value)}
              className="relative cursor-pointer rounded-md px-2 py-1 text-center whitespace-nowrap hover:text-white"
            >
              {renderOptionContent(option, active)}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <button
      type="button"
      aria-label={ariaLabel ? `${ariaLabel}: ${current.label}` : undefined}
      title={title ?? `Click to switch to ${next.label}`}
      onClick={() => onChange(next.value)}
      className={cn(
        "relative inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-lg border border-subtle bg-canvas p-0.5 text-[11px] font-medium transition-colors hover:border-strong",
        className
      )}
    >
      {prefix ? (
        <span className="px-1.5 font-mono text-[10px] tracking-wider text-[#64748b] uppercase">{prefix}</span>
      ) : null}
      {options.map((option) => {
        const active = option.value === current.value
        return (
          <span key={option.value} className="relative rounded-md px-2 py-1 text-center whitespace-nowrap">
            {renderOptionContent(option, active)}
          </span>
        )
      })}
    </button>
  )
}
