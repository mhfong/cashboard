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
        className="pointer-events-none absolute top-full left-3 z-20 mt-2 hidden w-56 rounded-xl border border-[#191C2F] bg-[#171B27] px-3 py-2 text-xs leading-relaxed text-muted-foreground shadow-none group-focus-within/tip:block group-hover/tip:block"
      >
        {note}
      </p>
    </div>
  )
}
