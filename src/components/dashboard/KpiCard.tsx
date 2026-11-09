import { motion, useReducedMotion } from "framer-motion"
import { ChangePill } from "@/components/ledger/ChangePill.tsx"

export function KpiCard({
  label,
  value,
  change,
  changeLabel,
  delay = 0,
}: {
  label: string
  value: string
  change: number
  changeLabel: string
  delay?: number
}) {
  const reduce = useReducedMotion()
  return (
    <motion.article
      className="kpi-accent ledger-card relative p-5"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: "easeOut" }}
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-3 text-[1.65rem] leading-none font-semibold tracking-tight text-white tabular-nums">
        {value}
      </p>
      <ChangePill className="mt-4" value={change} label={changeLabel} />
    </motion.article>
  )
}
