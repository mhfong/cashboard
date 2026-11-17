import type { ReactNode } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { Sparkline } from "@/components/charts/Sparkline.tsx"
import { enterFromCorner } from "@/components/dashboard/enter.ts"
import { HoverNote } from "@/components/dashboard/HoverNote.tsx"
import type { CashFlowStatus } from "@/lib/dashboard.ts"
import { cn } from "@/lib/utils.ts"

export function StatusCard({
  label,
  status,
  detail,
  note,
  icon,
  series,
  delay = 0,
}: {
  label: string
  status: CashFlowStatus
  detail: string
  note: string
  icon: ReactNode
  series: readonly number[]
  delay?: number
}) {
  const reduce = useReducedMotion()
  const healthy = status === "Healthy"
  const accent = healthy ? "#68d391" : "#f07178"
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
        <p
          className={cn(
            "font-mono-num mt-3 text-[1.65rem] leading-none font-medium",
            healthy ? "text-[#68d391]" : "text-[#f07178]"
          )}
        >
          {status}
        </p>
        <span
          className="saas-badge mt-3"
          style={{
            color: accent,
            background: `${accent}1f`,
            borderColor: `${accent}47`,
          }}
        >
          {healthy ? "Within income" : "Expense above income"}
        </span>
        <p className="mt-2 text-xs text-[#64748b]">{detail}</p>
        <Sparkline className="mt-3 h-12 w-full" values={series} color={accent} />
      </motion.article>
    </HoverNote>
  )
}
