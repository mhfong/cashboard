import { useReducedMotion } from "framer-motion"
import { useCountUp } from "@/os/use-count-up.ts"
import { formatHkdInt, formatSignedHkdInt } from "@/os/format.ts"

export function CountUp({
  value,
  format = "hkd",
  className,
}: {
  value: number
  format?: "hkd" | "signed-hkd" | "percent"
  className?: string
}) {
  const reduce = useReducedMotion()
  const shown = useCountUp(value, !reduce)
  const text =
    format === "percent"
      ? `${shown.toFixed(1)}%`
      : format === "signed-hkd"
        ? formatSignedHkdInt(shown)
        : formatHkdInt(shown)
  return <div className={className}>{text}</div>
}
