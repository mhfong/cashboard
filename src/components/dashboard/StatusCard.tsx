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
  delay = 0,
}: {
  label: string
  status: CashFlowStatus
  detail: string
  note: string
  delay?: number
}) {
  const reduce = useReducedMotion()
  const healthy = status === "Healthy"
  return (
    <HoverNote label={label} note={note}>
      <motion.article
        tabIndex={0}
        className="kpi-accent ledger-card ledger-hover relative h-full p-5 outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        {...enterFromCorner(reduce, delay)}
      >
        <p className="text-sm text-muted-foreground">{label}</p>
        <p
          className={cn(
            "mt-3 inline-flex h-8 items-center rounded-full px-3 text-sm font-medium",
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
