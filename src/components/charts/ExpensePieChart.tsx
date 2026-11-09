const SLICE_COLORS = [
  "var(--orange)",
  "var(--chart-up)",
  "var(--positive)",
  "var(--negative)",
  "oklch(0.78 0.04 270)",
  "oklch(0.62 0.08 250)",
]

function slicePath(
  cx: number,
  cy: number,
  radius: number,
  start: number,
  end: number
): string {
  const large = end - start > Math.PI ? 1 : 0
  const x1 = cx + radius * Math.cos(start)
  const y1 = cy + radius * Math.sin(start)
  const x2 = cx + radius * Math.cos(end)
  const y2 = cy + radius * Math.sin(end)
  return `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`
}

function layoutSlices(
  categories: readonly { category: string; amount: number }[],
  total: number
) {
  const slices: {
    category: string
    amount: number
    path: string
    color: string
  }[] = []
  let angle = -Math.PI / 2
  for (let index = 0; index < categories.length; index += 1) {
    const item = categories[index]
    if (!item) continue
    const sweep = total === 0 ? 0 : (item.amount / total) * Math.PI * 2
    const end = angle + sweep
    slices.push({
      category: item.category,
      amount: item.amount,
      path: slicePath(100, 100, 78, angle, end),
      color: SLICE_COLORS[index % SLICE_COLORS.length] ?? "var(--orange)",
    })
    angle = end
  }
  return slices
}

export function ExpensePieChart({
  categories,
}: {
  categories: readonly { category: string; amount: number }[]
}) {
  const total = categories.reduce((sum, item) => sum + item.amount, 0)
  const slices = layoutSlices(categories, total)

  return (
    <section className="ledger-card p-5">
      <h2 className="text-lg font-medium text-white">Expense by category</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Average of the last 3 months. Sample split only.
      </p>
      <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
        <svg
          viewBox="0 0 200 200"
          className="h-48 w-48 shrink-0"
          role="img"
          aria-label="Pie chart of average expense by category"
        >
          {slices.map((slice) => (
            <path
              key={slice.category}
              d={slice.path}
              fill={slice.color}
              stroke="oklch(0.185 0.02 275)"
              strokeWidth="2"
            />
          ))}
        </svg>
        <ul className="grid w-full gap-2 text-sm">
          {slices.map((slice) => (
            <li
              key={slice.category}
              className="flex items-center justify-between gap-3"
            >
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: slice.color }}
                />
                {slice.category}
              </span>
              <span className="text-white tabular-nums">
                {total === 0
                  ? "0%"
                  : `${Math.round((slice.amount / total) * 100)}%`}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
