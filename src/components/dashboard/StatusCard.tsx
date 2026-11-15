import { motion, useReducedMotion } from "framer-motion"
import { enterFromCorner } from "@/components/dashboard/enter.ts"
import { HoverNote } from "@/components/dashboard/HoverNote.tsx"
import type { CashFlowStatus } from "@/lib/dashboard.ts"
import { cn } from "@/lib/utils.ts"

export function StatusCard({
  label,
  status,
  detail,
  note,
  emphasis = false,
  delay = 0,
}: {
  label: string
  status: CashFlowStatus
  detail: string
  note: string
  emphasis?: boolean
  delay?: number
}) {
  const reduce = useReducedMotion()
  const healthy = status === "Healthy"
  return (
    <HoverNote label={label} note={note}>
      <motion.article
        tabIndex={0}
        className={cn(
          "kpi-accent ledger-card ledger-hover relative h-full outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
          emphasis ? "p-5 sm:p-6" : "p-4"
        )}
        {...enterFromCorner(reduce, delay)}
      >
        <p className={emphasis ? "text-sm text-muted-foreground" : "text-xs text-muted-foreground"}>
          {label}
        </p>
        <p
          className={cn(
            "mt-3 inline-flex items-center rounded-full font-medium",
            emphasis ? "h-10 px-4 text-base" : "h-8 px-3 text-sm",
            healthy
              ? "bg-positive/15 text-positive"
              : "bg-negative/15 text-negative"
          )}
        >
          {status}
        </p>
        <p className="mt-4 text-sm text-muted-foreground">{detail}</p>
      </motion.article>
    </HoverNote>
  )
}
