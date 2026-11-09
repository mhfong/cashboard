import { candleTone, type Candle } from "@/lib/candles.ts"

export function Candlestick({ candles }: { candles: readonly Candle[] }) {
  const width = 280
  const height = 112
  const max = Math.max(...candles.map((candle) => candle.high))
  const min = Math.min(...candles.map((candle) => candle.low))
  const span = max - min || 1
  const slot = width / Math.max(candles.length, 1)
  const y = (value: number) => 8 + (1 - (value - min) / span) * (height - 16)

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-28 w-full"
      role="img"
      aria-label="Sample candlestick chart"
    >
      {candles.map((candle, index) => {
        const tone = candleTone(candle)
        const color = tone === "up" ? "var(--positive)" : "var(--negative)"
        const center = index * slot + slot / 2
        const bodyTop = y(Math.max(candle.open, candle.close))
        const bodyBottom = y(Math.min(candle.open, candle.close))
        const bodyHeight = Math.max(2.5, bodyBottom - bodyTop)
        return (
          <g key={`${candle.open}-${index}`}>
            <line
              x1={center}
              x2={center}
              y1={y(candle.high)}
              y2={y(candle.low)}
              stroke={color}
              strokeWidth="1.4"
            />
            <rect
              x={center - 3.5}
              y={bodyTop}
              width="7"
              height={bodyHeight}
              rx="1"
              fill={color}
            />
          </g>
        )
      })}
    </svg>
  )
}
