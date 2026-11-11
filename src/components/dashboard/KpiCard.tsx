import { motion, useReducedMotion } from "framer-motion"
import { enterFromCorner } from "@/components/dashboard/enter.ts"
import { HoverNote } from "@/components/dashboard/HoverNote.tsx"
import { useCountUp } from "@/components/dashboard/use-count-up.ts"
import { ChangePill } from "@/components/ledger/ChangePill.tsx"
import { formatSignedPercent } from "@/lib/dashboard.ts"
import { formatHkd } from "@/lib/money.ts"

export function KpiCard({
  label,
  amount,
  change,
  note,
  delay = 0,
}: {
  label: string
  amount: number
  change: number
  note: string
  delay?: number
}) {
  const reduce = useReducedMotion()
  const shownAmount = useCountUp(amount, reduce === false)
  const shownChange = useCountUp(change, reduce === false)

  return (
    <HoverNote label={label} note={note}>
      <motion.article
        tabIndex={0}
        className="kpi-accent ledger-card ledger-hover relative h-full p-5 outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        {...enterFromCorner(reduce, delay)}
      >
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-3 text-[1.65rem] leading-none font-semibold tracking-tight text-foreground tabular-nums">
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
