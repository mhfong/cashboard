import { useId, useMemo } from "react"
import { smoothCurvePath } from "@/os/logic.ts"
import { cn } from "@/lib/utils.ts"

export function KpiSparkline({
  values,
  color,
  className,
}: {
  values: readonly number[]
  color: string
  className?: string
}) {
  const uid = useId()
  const geom = useMemo(() => {
    const clean = values.filter((v) => Number.isFinite(v))
    if (clean.length < 2) return null
    const w = 78
    const h = 26
    const padX = 3
    const padY = 4
    const min = Math.min(...clean)
    const max = Math.max(...clean)
    const span = Math.max(1e-6, max - min)
    const pts = clean.map((val, idx) => ({
      x: +(padX + (idx / (clean.length - 1)) * (w - padX * 2)).toFixed(1),
      y: +(h - padY - ((val - min) / span) * (h - padY * 2)).toFixed(1),
    }))
    const curve = smoothCurvePath(pts)
    const last = pts[pts.length - 1]!
    const first = pts[0]!
    const area = `${curve} L ${last.x} ${h} L ${first.x} ${h} Z`
    return { w, h, curve, area, last }
  }, [values])

  if (!geom) return null

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${geom.w} ${geom.h}`}
      className={cn("h-[26px] w-[78px] shrink-0 overflow-visible", className)}
    >
      <defs>
        <linearGradient id={`${uid}-area`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={geom.area} fill={`url(#${uid}-area)`} />
      <path
        d={geom.curve}
        fill="none"
        stroke={color}
        strokeWidth="1.85"
        strokeLinecap="round"
        style={{ filter: `drop-shadow(0 2px 5px color-mix(in srgb, ${color} 40%, transparent))` }}
      />
      <circle cx={geom.last.x} cy={geom.last.y} r="4.6" fill={color} fillOpacity="0.22" />
      <circle cx={geom.last.x} cy={geom.last.y} r="2.1" fill="var(--bg-surface)" stroke={color} strokeWidth="1.7" />
    </svg>
  )
}
