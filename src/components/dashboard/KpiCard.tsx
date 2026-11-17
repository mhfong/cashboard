import type { ReactNode } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { Sparkline } from "@/components/charts/Sparkline.tsx"
import { enterFromCorner } from "@/components/dashboard/enter.ts"
import { HoverNote } from "@/components/dashboard/HoverNote.tsx"
import { useCountUp } from "@/components/dashboard/use-count-up.ts"
import { formatSignedPercent } from "@/lib/dashboard.ts"
import { formatHkd } from "@/lib/money.ts"

export function KpiCard({
  label,
  amount,
  change,
  note,
  detail,
  icon,
  accent,
  series,
  delay = 0,
}: {
  label: string
  amount: number
  change: number
  note: string
  detail: string
  icon: ReactNode
  accent: string
  series: readonly number[]
  delay?: number
}) {
  const reduce = useReducedMotion()
  const shownAmount = useCountUp(amount, reduce === false)
  const shownChange = useCountUp(change, reduce === false)

  return (
    <HoverNote label={label} note={note}>
      <motion.article
        tabIndex={0}
        className="saas-card relative h-full p-4 outline-none focus-visible:ring-2 focus-visible:ring-[#e59960]/60"
        {...enterFromCorner(reduce, delay)}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-[12px] font-medium text-[#94a3b8]">{label}</p>
          <span style={{ color: accent }}>{icon}</span>
        </div>
        <p className="font-mono-num mt-3 text-[1.65rem] leading-none font-medium tracking-tight text-[#e2e8f0]">
          {formatHkd(shownAmount, { digits: 0 })}
        </p>
        <span
          className="saas-badge mt-3"
          style={{
            color: accent,
            background: `${accent}1f`,
            borderColor: `${accent}47`,
          }}
        >
          {formatSignedPercent(shownChange)}
        </span>
        <p className="mt-2 text-xs text-[#64748b]">{detail}</p>
        <Sparkline className="mt-3 h-12 w-full" values={series} color={accent} />
      </motion.article>
    </HoverNote>
  )
}
