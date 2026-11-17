import type { ReactNode } from "react"

export function HoverNote({
  label,
  note,
  children,
}: {
  label: string
  note: string
  children: ReactNode
}) {
  return (
    <div className="group/tip relative h-full">
      {children}
      <p
        role="tooltip"
        aria-label={label}
        className="pointer-events-none absolute top-full left-3 z-20 mt-2 hidden w-56 rounded-xl border border-[#282c37] bg-[#232732] px-3 py-2 text-xs leading-relaxed text-[#94a3b8] shadow-none group-focus-within/tip:block group-hover/tip:block"
      >
        {note}
      </p>
    </div>
  )
}
