import { motion, useReducedMotion } from "framer-motion"
import { enterFromCorner } from "@/components/dashboard/enter.ts"
import { HoverNote } from "@/components/dashboard/HoverNote.tsx"
import { useCountUp } from "@/components/dashboard/use-count-up.ts"
import { ChangePill } from "@/components/ledger/ChangePill.tsx"
import { formatSignedPercent } from "@/lib/dashboard.ts"
import { formatHkd } from "@/lib/money.ts"
import { cn } from "@/lib/utils.ts"

export function KpiCard({
  label,
  amount,
  change,
  note,
  emphasis = false,
  delay = 0,
}: {
  label: string
  amount: number
  change: number
  note: string
  emphasis?: boolean
  delay?: number
}) {
  const reduce = useReducedMotion()
  const shownAmount = useCountUp(amount, reduce === false)
  const shownChange = useCountUp(change, reduce === false)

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
            "mt-3 leading-none font-semibold tracking-tight text-foreground tabular-nums",
            emphasis ? "text-[1.85rem] sm:text-[2.15rem]" : "text-[1.35rem]"
          )}
        >
          {formatHkd(shownAmount, { digits: 0 })}
        </p>
        <ChangePill
          className="mt-4"
          value={shownChange}
          label={formatSignedPercent(shownChange)}
        />
      </motion.article>
    </HoverNote>
  )
}
