import { motion, useReducedMotion } from "framer-motion"
import { Sparkline } from "@/components/charts/Sparkline.tsx"
import { ChangePill } from "@/components/ledger/ChangePill.tsx"

export function KpiCard({
  label,
  value,
  change,
  changeLabel,
  series,
  delay = 0,
}: {
  label: string
  value: string
  change: number
  changeLabel: string
  series: readonly number[]
  delay?: number
}) {
  const reduce = useReducedMotion()
  return (
    <motion.article
      className="kpi-accent ledger-card relative min-h-[168px] overflow-hidden p-5"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: "easeOut" }}
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-[1.65rem] leading-none font-semibold tracking-tight text-white tabular-nums">
        {value}
      </p>
      <ChangePill className="mt-3" value={change} label={changeLabel} />
      <Sparkline
        className="mt-2 h-16 w-full"
        values={series}
        tone={change >= 0 ? "up" : "down"}
      />
    </motion.article>
  )
}
