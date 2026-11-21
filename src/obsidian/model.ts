export const PIE_SPECTRUM = [
  "#f07178",
  "#e59960",
  "#ecc46b",
  "#68d391",
  "#56d4c8",
  "#76b9f0",
  "#a78bfa",
  "#e879a8",
] as const

export type PieInput = { id: string; label: string; value: number }
export type PieMode = "donut" | "pie"

export type PieSlice = PieInput & {
  color: string
  percent: number
  path: string
  active: boolean
}

const RISK_CYCLE = ["warning", "critical", "healthy"] as const
export type RiskLevel = (typeof RISK_CYCLE)[number]
export type Severity = "critical" | "warning" | "nominal" | "milestone"

export type TimelineEvent = {
  id: string
  lane: "cards" | "bills" | "income"
  title: string
  detail: string
  date: string
  severity: Severity
  amount?: number
}

export type PlacedEvent = TimelineEvent & { positionPct: number }

export function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number)
  const shifted = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days))
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0")
  const d = String(shifted.getUTCDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`)
  const end = Date.parse(`${to}T00:00:00Z`)
  return Math.round((end - start) / 86_400_000)
}

function polar(radius: number, angle: number): [number, number] {
  const rad = (angle * Math.PI) / 180
  return [50 + radius * Math.cos(rad), 50 + radius * Math.sin(rad)]
}

export function slicePath(start: number, end: number, mode: PieMode): string {
  const radius = 38
  const inner = mode === "donut" ? 24 : 0
  const sweep = end - start
  if (sweep >= 359.9) {
    if (mode === "pie") {
      return `M 50 50 m -${radius} 0 a ${radius} ${radius} 0 1 1 ${radius * 2} 0 a ${radius} ${radius} 0 1 1 -${radius * 2} 0`
    }
    return `M ${50 + radius} 50 A ${radius} ${radius} 0 1 1 ${50 - radius} 50 A ${radius} ${radius} 0 1 1 ${50 + radius} 50 M ${50 + inner} 50 A ${inner} ${inner} 0 1 0 ${50 - inner} 50 A ${inner} ${inner} 0 1 0 ${50 + inner} 50 Z`
  }
  const large = sweep > 180 ? 1 : 0
  const [x1, y1] = polar(radius, start)
  const [x2, y2] = polar(radius, end)
  if (mode === "pie") {
    return `M 50 50 L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`
  }
  const [ix1, iy1] = polar(inner, start)
  const [ix2, iy2] = polar(inner, end)
  return `M ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} L ${ix2} ${iy2} A ${inner} ${inner} 0 ${large} 0 ${ix1} ${iy1} Z`
}

export function layoutPie(
  items: readonly PieInput[],
  hidden: ReadonlySet<string>,
  mode: PieMode
): { slices: PieSlice[]; activeTotal: number } {
  const activeTotal = items.reduce(
    (sum, item) => (hidden.has(item.id) ? sum : sum + item.value),
    0
  )
  const ranked = items
    .filter((item) => !hidden.has(item.id) && item.value > 0 && activeTotal > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
  let cursor = 0
  const slices: PieSlice[] = ranked.map((item, index) => {
    const share = item.value / activeTotal
    const start = cursor
    const end = cursor + share * 360
    cursor = end
    return {
      ...item,
      color: PIE_SPECTRUM[index % PIE_SPECTRUM.length] ?? PIE_SPECTRUM[0],
      percent: Math.round(share * 100),
      path: slicePath(start, end, mode),
      active: true,
    }
  })
  const inactive = items
    .filter((item) => hidden.has(item.id))
    .map((item) => ({
      ...item,
      color: "#64748b",
      percent: 0,
      path: "",
      active: false,
    }))
  return { slices: [...slices, ...inactive], activeTotal }
}

export function nextRisk(level: RiskLevel): RiskLevel {
  const index = RISK_CYCLE.indexOf(level)
  return RISK_CYCLE[(index + 1) % RISK_CYCLE.length] ?? "warning"
}

const SEVERITY_RANK: Record<Severity, number> = {
  nominal: 0,
  milestone: 0,
  warning: 1,
  critical: 2,
}

export function placeEvents(
  events: readonly TimelineEvent[],
  asOf: string,
  days: number
): { nowPct: number; events: PlacedEvent[] } {
  const start = addDays(asOf, -days / 2)
  const placed = events.flatMap((event) => {
    const fromStart = daysBetween(start, event.date)
    if (fromStart < 0 || fromStart > days) return []
    return [{ ...event, positionPct: (fromStart / days) * 100 }]
  })
  return { nowPct: 50, events: placed }
}

export function assessHealth(
  events: readonly PlacedEvent[],
  nowPct: number,
  override: RiskLevel | null
) {
  const upcoming = events
    .filter((event) => event.positionPct > nowPct)
    .sort((a, b) => a.positionPct - b.positionPct)
  const driver =
    [...upcoming].sort(
      (a, b) =>
        SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
        a.positionPct - b.positionPct
    )[0] ?? null
  const inherent: RiskLevel =
    driver?.severity === "critical"
      ? "critical"
      : driver?.severity === "warning"
        ? "warning"
        : "healthy"
  const level = override ?? inherent
  const score = level === "critical" ? 88 : level === "warning" ? 67 : 14
  const calm = upcoming.filter(
    (event) => event.severity === "nominal" || event.severity === "milestone"
  ).length
  const coverage = upcoming.length ? Math.round((calm / upcoming.length) * 100) : 100
  const count = upcoming.filter((event) => {
    if (level === "healthy") return event.severity === "nominal" || event.severity === "milestone"
    return event.severity === level
  }).length
  return { level, score, coverage, upcoming, driver, count }
}

export function riskLabel(level: RiskLevel): string {
  if (level === "critical") return "Critical"
  if (level === "warning") return "At Risk"
  return "Healthy"
}

export function riskPill(level: RiskLevel, count: number): string {
  if (level === "critical") return `CRITICAL · ${count}`
  if (level === "warning") return `AT RISK · ${count}`
  return `HEALTHY · ${count}`
}

export function smoothLine(points: readonly { x: number; y: number }[]): string {
  const first = points[0]
  if (!first) return ""
  if (points.length === 1) return `M ${first.x} ${first.y}`
  let path = `M ${first.x} ${first.y}`
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index]
    const p1 = points[index]
    const p2 = points[index + 1]
    const p3 = points[index + 2] ?? p2
    if (!p0 || !p1 || !p2 || !p3) continue
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    path += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`
  }
  return path
}
