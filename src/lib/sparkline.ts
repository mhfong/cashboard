export type Point = {
  x: number
  y: number
}

export function scaleSeries(
  values: readonly number[],
  width: number,
  height: number,
  pad = 8
): Point[] {
  if (values.length === 0 || width <= 0 || height <= 0) {
    return []
  }

  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const step = values.length === 1 ? 0 : width / (values.length - 1)

  return values.map((value, index) => ({
    x: Number((index * step).toFixed(2)),
    y: Number(
      (pad + (1 - (value - min) / span) * (height - pad * 2)).toFixed(2)
    ),
  }))
}

export function smoothPath(points: readonly Point[]): string {
  const first = points[0]
  if (!first) {
    return ""
  }
  if (points.length === 1) {
    return `M ${first.x} ${first.y}`
  }

  let path = `M ${first.x} ${first.y}`
  for (let index = 0; index < points.length - 1; index += 1) {
    const current = points[index]
    const next = points[index + 1]
    if (!current || !next) {
      continue
    }
    const midX = Number(((current.x + next.x) / 2).toFixed(2))
    path += ` C ${midX} ${current.y}, ${midX} ${next.y}, ${next.x} ${next.y}`
  }
  return path
}

export function areaPath(points: readonly Point[], height: number): string {
  const line = smoothPath(points)
  const first = points[0]
  const last = points[points.length - 1]
  if (!line || !first || !last) {
    return ""
  }
  return `${line} L ${last.x} ${height} L ${first.x} ${height} Z`
}
