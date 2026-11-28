import { useReducedMotion } from "framer-motion"
import { useCountUp } from "@/components/dashboard/use-count-up.ts"
import { formatHkdInt, formatSignedHkdInt } from "@/os/format.ts"

export function CountUp({
  value,
  format = "hkd",
  className,
  run = 0,
}: {
  value: number
  format?: "hkd" | "signed-hkd" | "percent"
  className?: string
  run?: number
}) {
  const reduce = useReducedMotion()
  const shown = useCountUp(value, !reduce, run)
  const text =
    format === "percent"
      ? `${shown.toFixed(1)}%`
      : format === "signed-hkd"
        ? formatSignedHkdInt(shown)
        : formatHkdInt(shown)
  return <div className={className}>{text}</div>
}
