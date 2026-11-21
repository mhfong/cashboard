import { useEffect, useState } from "react"

export function useCountUp(target: number, animate: boolean, run = 0) {
  const [value, setValue] = useState(animate ? 0 : target)

  useEffect(() => {
    if (!animate) return
    let frame = 0
    const start = performance.now()
    const duration = 1000
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - progress) ** 3
      setValue(target * eased)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [animate, target, run])

  return animate ? value : target
}
