export function enterFromCorner(reduce: boolean | null, delay = 0) {
  if (reduce) {
    return { initial: false as const, transition: { duration: 0 } }
  }
  return {
    initial: { opacity: 0, x: -14, y: -10 },
    animate: { opacity: 1, x: 0, y: 0 },
    transition: { duration: 0.45, delay, ease: "easeOut" as const },
  }
}
