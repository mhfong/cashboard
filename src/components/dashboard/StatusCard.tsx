import { motion, useReducedMotion } from "framer-motion"
import type { CashFlowStatus } from "@/lib/dashboard.ts"
import { cn } from "@/lib/utils.ts"

export function StatusCard({
  label,
  status,
  detail,
  delay = 0,
}: {
  label: string
  status: CashFlowStatus
  detail: string
  delay?: number
}) {
  const reduce = useReducedMotion()
  const healthy = status === "Healthy"
  return (
    <motion.article
      className="kpi-accent ledger-card relative p-5"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: "easeOut" }}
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
  )
}
