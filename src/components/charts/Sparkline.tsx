import { useId } from "react"
import { areaPath, scaleSeries, smoothPath } from "@/lib/sparkline.ts"

export function Sparkline({
  values,
  tone,
  color,
  endLabel,
  className,
}: {
  values: readonly number[]
  tone?: "up" | "down"
  color?: string
  endLabel?: string
  className?: string
}) {
  const width = 320
  const height = 96
  const points = scaleSeries(values, width, height, 12)
  const line = smoothPath(points)
  const area = areaPath(points, height)
  const last = points[points.length - 1]
  const rawId = useId().replace(/:/g, "")
  const gradientId = `spark-${rawId}`
  const stroke = color ?? (tone === "down" ? "var(--chart-down)" : "var(--chart-up)")

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      role="img"
      aria-hidden
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.38" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      {area ? <path d={area} fill={`url(#${gradientId})`} /> : null}
      {line ? (
        <path
          d={line}
          fill="none"
          stroke={stroke}
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="spark-line"
        />
      ) : null}
      {last ? <circle cx={last.x} cy={last.y} r="3.5" fill={stroke} /> : null}
      {endLabel && last ? (
        <text
          x={Math.max(0, last.x - 52)}
          y={Math.max(14, last.y - 10)}
          fill="oklch(0.8 0.02 270)"
          fontSize="11"
        >
          {endLabel}
        </text>
      ) : null}
    </svg>
  )
}
