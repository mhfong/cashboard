import { useEffect, useState } from "react"

export function useCountUp(target: number, animate: boolean) {
  const [value, setValue] = useState(0)

  useEffect(() => {
    if (!animate) return
    let frame = 0
    const start = performance.now()
    const duration = 800
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - progress) ** 3
      setValue(target * eased)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [animate, target])

  return animate ? value : target
}
