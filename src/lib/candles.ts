export type Candle = {
  open: number
  high: number
  low: number
  close: number
}

export function candleTone(candle: Candle): "up" | "down" {
  return candle.close >= candle.open ? "up" : "down"
}
