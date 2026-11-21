import { useId, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react"
import { useReducedMotion } from "framer-motion"
import {
  Landmark,
  Shield,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react"
import { Sparkline } from "@/components/charts/Sparkline.tsx"
import { useCountUp } from "@/components/dashboard/use-count-up.ts"
import { PanelEmpty, PanelSkeleton } from "@/components/dashboard/panel-state.tsx"
import { DATA, type LedgerRow } from "@/obsidian/config.ts"
import {
  daysBetween,
  layoutPie,
  riskLabel,
  smoothLine,
  type PieMode,
  type PlacedEvent,
  type Severity,
} from "@/obsidian/model.ts"
import { useObsidian, type Timeframe } from "@/obsidian/state.tsx"
import { formatSignedPercent } from "@/lib/dashboard.ts"
import { formatHkd } from "@/lib/money.ts"
import { cn } from "@/lib/utils.ts"

function monthsFor(timeframe: Timeframe) {
  if (timeframe === "1M") return DATA.months.slice(-1)
  return DATA.months
}

function Card({
  children,
  className,
  delay = 0,
  id,
}: {
  children: ReactNode
  className?: string
  delay?: number
  id?: string
}) {
  return (
    <section
      id={id}
      className={cn("obs-card reveal-item p-5", className)}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </section>
  )
}

export function HealthBanner() {
  const reduce = useReducedMotion()
  const { health, simulateNext, focusEvent, replay } = useObsidian()
  const score = useCountUp(health.score, reduce !== true, replay)
  const driver = health.driver
  const days = driver ? Math.max(0, daysBetween(DATA.asOf, driver.date)) : 0
  const tone =
    health.level === "critical" ? "red" : health.level === "warning" ? "amber" : "green"
  return (
    <Card className={cn("risk-banner", `is-${tone}`)} delay={0}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className={cn("risk-beacon", `is-${tone}`, reduce && "is-still")} />
            <span className={cn("obs-badge", `is-${tone}`)}>{riskLabel(health.level)}</span>
            <span className="obs-badge is-cyan">Coverage {health.coverage}%</span>
          </div>
          <h2 className="mt-3 text-lg font-medium text-[#e2e8f0]">
            {driver
              ? `${driver.title} is the next ${riskLabel(health.level).toLowerCase()} event`
              : "No upcoming risk events after today"}
          </h2>
          <p className="mt-1 text-sm text-[#94a3b8]">
            {driver
              ? `${driver.detail}. Due in ${days} day${days === 1 ? "" : "s"}.`
              : "Upcoming timeline events are nominal."}{" "}
            Sample schedule only.
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] tracking-wide text-[#64748b] uppercase">Risk score</p>
          <p
            className="font-mono-num text-[1.7rem] font-medium text-[#e2e8f0]"
            data-count-target={health.score}
            data-decimals="0"
          >
            {Math.round(score)}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="obs-ghost" onClick={simulateNext}>
          Simulate Next State
        </button>
        <button
          type="button"
          className="obs-ghost"
          onClick={() => driver && focusEvent(driver.id)}
        >
          Inspect on Timeline
        </button>
      </div>
    </Card>
  )
}

const KPI = [
  {
    label: "Net Cash Flow",
    amount: DATA.averages.saving,
    change: DATA.averages.savingChange,
    caption: "Last 3 months",
    color: "#68d391",
    values: DATA.months.map((month) => month.net),
    icon: Wallet,
  },
  {
    label: "Average Income",
    amount: DATA.averages.income,
    change: DATA.averages.incomeChange,
    caption: "Last 3 months",
    color: "#56d4c8",
    values: DATA.months.map((month) => month.income),
    icon: TrendingUp,
  },
  {
    label: "Average Expense",
    amount: DATA.averages.expense,
    change: DATA.averages.expenseChange,
    caption: "Last 3 months",
    color: "#f07178",
    values: DATA.months.map((month) => month.expense),
    icon: TrendingDown,
  },
  {
    label: "Total Assets",
    amount: DATA.balance.amount,
    change: DATA.balance.change,
    caption: "Sample balance",
    color: "#a78bfa",
    values: DATA.months.map((month) => month.investments + month.savings),
    icon: Landmark,
  },
] as const

export function KpiRow() {
  const reduce = useReducedMotion()
  const { replay } = useObsidian()
  return (
    <div id="comp-03" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {KPI.map((item, index) => {
        const Icon = item.icon
        return (
          <KpiCard
            key={item.label}
            label={item.label}
            amount={item.amount}
            change={item.change}
            caption={item.caption}
            color={item.color}
            values={item.values}
            icon={<Icon className="size-3.5" />}
            animate={reduce !== true}
            run={replay}
            delay={index * 65}
          />
        )
      })}
    </div>
  )
}

function KpiCard({
  label,
  amount,
  change,
  caption,
  color,
  values,
  icon,
  animate,
  run,
  delay,
}: {
  label: string
  amount: number
  change: number
  caption: string
  color: string
  values: readonly number[]
  icon: React.ReactNode
  animate: boolean
  run: number
  delay: number
}) {
  const shown = useCountUp(amount, animate, run)
  const up = change >= 0
  return (
    <article className="obs-card kpi-card reveal-item p-4" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono-num text-[11px] font-semibold tracking-[0.05em] text-[#94a3b8] uppercase">
          {label}
        </p>
        <span
          className="flex size-7 items-center justify-center rounded-lg border"
          style={{ color, background: `${color}1f`, borderColor: `${color}47` }}
        >
          {icon}
        </span>
      </div>
      <p
        className="font-mono-num mt-3 text-[1.65rem] leading-none font-bold text-[#e2e8f0]"
        data-count-target={amount}
        data-prefix="HK$ "
        data-decimals="0"
      >
        {formatHkd(shown, { digits: 0 })}
      </p>
      <span className={cn("obs-badge mt-3", up ? "is-green" : "is-red")}>
        {formatSignedPercent(change)}
      </span>
      <p className="mt-2 text-xs text-[#64748b]">{caption}</p>
      <Sparkline className="mt-3 h-9 w-full" values={values} color={color} />
    </article>
  )
}

const SERIES = [
  { id: "income", label: "Income", color: "#e59960", key: "income" },
  { id: "expense", label: "Expense", color: "#76b9f0", key: "expense" },
  { id: "net", label: "Net", color: "#56d4c8", key: "net" },
  { id: "investments", label: "Investments", color: "#a78bfa", key: "investments" },
  { id: "savings", label: "Savings", color: "#f07178", key: "savings" },
] as const

export function AreaChart() {
  const { timeframe } = useObsidian()
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [hover, setHover] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState({ x: 12, y: 12 })
  const months = monthsFor(timeframe)
  const width = 720
  const height = 260
  const pad = { l: 44, r: 12, t: 16, b: 28 }
  const active = SERIES.filter((series) => !hidden.has(series.id))
  const max = Math.max(
    1,
    ...months.flatMap((month) => active.map((series) => Math.abs(month[series.key])))
  )
  const slot = months.length ? (width - pad.l - pad.r) / Math.max(months.length - 1, 1) : 0
  const yOf = (value: number) =>
    pad.t + (1 - Math.max(0, value) / max) * (height - pad.t - pad.b)
  const rawId = useId().replace(/:/g, "")

  function move(event: MouseEvent<SVGSVGElement>) {
    const rect = box.current?.getBoundingClientRect()
    if (!rect || months.length === 0) return
    const local = ((event.clientX - rect.left) / rect.width) * width
    const index = Math.max(
      0,
      Math.min(months.length - 1, Math.round((local - pad.l) / Math.max(slot, 1)))
    )
    setHover(index)
    setTip({
      x: Math.min(rect.width - 160, Math.max(8, event.clientX - rect.left + 12)),
      y: Math.min(rect.height - 88, Math.max(8, event.clientY - rect.top - 28)),
    })
  }

  const month = hover == null ? null : months[hover]

  return (
    <Card id="comp-04" className="lg:col-span-8" delay={65}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-medium text-[#e2e8f0]">Cash flow trend</h2>
        <div className="flex flex-wrap gap-1">
          {SERIES.map((series) => (
            <button
              key={series.id}
              type="button"
              className={cn("obs-series", hidden.has(series.id) && "is-off")}
              onClick={() =>
                setHidden((current) => {
                  const next = new Set(current)
                  if (next.has(series.id)) next.delete(series.id)
                  else if (current.size < SERIES.length - 1) next.add(series.id)
                  return next
                })
              }
            >
              <span className="size-1.5 rounded-full" style={{ background: series.color }} />
              {series.label}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-xs text-[#64748b]">
        {timeframe === "1M" ? "Latest sample month." : "Six sample months. 1Y and ALL use the same window."}
      </p>
      <div ref={box} className="relative mt-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-64 w-full"
          role="img"
          aria-label="Cash flow trend"
          onMouseMove={move}
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            {active.map((series) => (
              <linearGradient key={series.id} id={`${rawId}-${series.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={series.color} stopOpacity="0.18" />
                <stop offset="100%" stopColor={series.color} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>
          {[0, 0.5, 1].map((step) => {
            const y = yOf(max * step)
            return (
              <g key={step}>
                <line x1={pad.l} x2={width - pad.r} y1={y} y2={y} stroke="#282c37" strokeDasharray="3 4" />
                <text x={pad.l - 8} y={y + 4} textAnchor="end" fill="#64748b" fontSize="11" fontFamily="JetBrains Mono Variable, monospace">
                  {Math.round((max * step) / 1000)}k
                </text>
              </g>
            )
          })}
          {active.map((series) => {
            const points = months.map((item, index) => ({
              x: pad.l + slot * index,
              y: yOf(item[series.key]),
            }))
            const line = smoothLine(points)
            const last = points[points.length - 1]
            const area = last ? `${line} L ${last.x} ${yOf(0)} L ${pad.l} ${yOf(0)} Z` : ""
            return (
              <g key={series.id}>
                <path d={area} fill={`url(#${rawId}-${series.id})`} />
                <path d={line} fill="none" stroke={series.color} strokeWidth="2" className="draw-line" />
              </g>
            )
          })}
          {month && hover != null ? (
            <line
              x1={pad.l + slot * hover}
              x2={pad.l + slot * hover}
              y1={pad.t}
              y2={height - pad.b}
              stroke="#3a4050"
            />
          ) : null}
          {months.map((item, index) => (
            <text
              key={item.id}
              x={pad.l + slot * index}
              y={height - 8}
              textAnchor="middle"
              fill="#64748b"
              fontSize="11"
              fontFamily="JetBrains Mono Variable, monospace"
            >
              {item.label}
            </text>
          ))}
        </svg>
        {month ? (
          <div className="obs-tip" style={{ left: tip.x, top: tip.y }}>
            <strong>{month.label}</strong>
            {active.map((series) => (
              <div key={series.id}>
                {series.label} {formatHkd(month[series.key], { digits: 0 })}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </Card>
  )
}

export function Guardrails() {
  const seed = DATA.guardrails
  const [flags, setFlags] = useState(() => Object.fromEntries(seed.map((item) => [item.id, item.on])))
  const [toast, setToast] = useState<string | null>(null)
  return (
    <Card id="comp-07" className="lg:col-span-4" delay={130}>
      <h2 className="flex items-center gap-2 text-base font-medium text-[#e2e8f0]">
        <Shield className="size-4 text-[#76b9f0]" />
        Guardrails
      </h2>
      <ul className="mt-4 space-y-2">
        {seed.map((item) => {
          const on = flags[item.id] ?? false
          return (
            <li key={item.id} className="rounded-lg bg-[#16181d] px-3 py-2">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-[#e2e8f0]">{item.title}</p>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={item.title}
                  className={cn("obs-switch", on && "is-on")}
                  onClick={() => {
                    setFlags((current) => ({ ...current, [item.id]: !on }))
                    setToast(`${item.title} ${on ? "off" : "on"}`)
                    window.setTimeout(() => setToast(null), 1600)
                  }}
                />
              </div>
              <p className="font-mono-num mt-1 text-[11px] text-[#64748b]">{item.detail}</p>
              <span className={cn("obs-badge mt-2", on ? "is-green" : "is-amber")}>
                {on ? "Active" : "Paused"}
              </span>
            </li>
          )
        })}
      </ul>
      {toast ? <p className="obs-toast" role="status">{toast}</p> : null}
    </Card>
  )
}

export function ComboChart() {
  const { timeframe, setTimeframe } = useObsidian()
  const [layers, setLayers] = useState({ expense: true, income: true })
  const [hover, setHover] = useState<number | null>(null)
  const months = monthsFor(timeframe === "1M" ? "6M" : timeframe)
  const width = 720
  const height = 280
  const pad = { l: 44, r: 44, t: 16, b: 28 }
  const maxExpense = Math.max(1, ...months.map((month) => month.expense))
  const maxIncome = Math.max(1, ...months.map((month) => month.income))
  const innerW = width - pad.l - pad.r
  const innerH = height - pad.t - pad.b
  const slot = innerW / Math.max(months.length, 1)
  const yExp = (value: number) => pad.t + (1 - value / maxExpense) * innerH
  const yInc = (value: number) => pad.t + (1 - value / maxIncome) * innerH
  const incomePoints = months.map((month, index) => ({
    x: pad.l + slot * index + slot / 2,
    y: yInc(month.income),
  }))
  const line = smoothLine(incomePoints)
  const rawId = useId().replace(/:/g, "")
  const active = hover == null ? null : months[hover]

  return (
    <Card id="comp-05" delay={180}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[#e2e8f0]">Income and expense</h2>
          <p className="mt-1 text-xs text-[#64748b]">
            Coral bars are monthly expense. The mint curve is income.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="category-pill-group">
            {(["6M", "1Y", "ALL"] as const).map((item) => (
              <button
                key={item}
                type="button"
                className={cn("category-pill", (timeframe === item || (item === "6M" && timeframe === "1M")) && "active")}
                onClick={() => setTimeframe(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <button type="button" className={cn("obs-series", !layers.expense && "is-off")} onClick={() => setLayers((c) => ({ ...c, expense: !c.expense }))}>
            Expenses
          </button>
          <button type="button" className={cn("obs-series", !layers.income && "is-off")} onClick={() => setLayers((c) => ({ ...c, income: !c.income }))}>
            Income
          </button>
        </div>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 h-72 w-full" role="img" aria-label="Income and expense">
        <defs>
          <linearGradient id={`${rawId}-bar`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(240,113,120,0.85)" />
            <stop offset="100%" stopColor="rgba(240,113,120,0.32)" />
          </linearGradient>
          <linearGradient id={`${rawId}-mint`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#68d391" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#68d391" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((step) => (
          <line key={step} x1={pad.l} x2={width - pad.r} y1={yExp(maxExpense * step)} y2={yExp(maxExpense * step)} stroke="#282c37" strokeDasharray="3 4" />
        ))}
        {layers.expense
          ? months.map((month, index) => {
              const barW = Math.min(28, slot * 0.42)
              const x = pad.l + slot * index + slot / 2 - barW / 2
              const y = yExp(month.expense)
              return (
                <rect
                  key={month.id}
                  x={x}
                  y={y}
                  width={barW}
                  height={Math.max(0, yExp(0) - y)}
                  rx="4"
                  fill={`url(#${rawId}-bar)`}
                  stroke="#f07178"
                  className="bar-grow"
                  style={{ animationDelay: `${index * 50}ms` }}
                  opacity={hover == null || hover === index ? 1 : 0.45}
                  onMouseEnter={() => setHover(index)}
                  onMouseLeave={() => setHover(null)}
                />
              )
            })
          : null}
        {layers.income ? (
          <>
            <path d={`${line} L ${incomePoints.at(-1)?.x ?? 0} ${yInc(0)} L ${incomePoints[0]?.x ?? 0} ${yInc(0)} Z`} fill={`url(#${rawId}-mint)`} />
            <path d={line} fill="none" stroke="#68d391" strokeWidth="2.5" className="draw-line" />
            {incomePoints.map((point, index) => (
              <circle
                key={months[index]?.id}
                cx={point.x}
                cy={point.y}
                r={hover === index ? 6 : 4}
                fill="#1b1e26"
                stroke="#68d391"
                strokeWidth="2"
              />
            ))}
          </>
        ) : null}
        {months.map((month, index) => (
          <text key={month.id} x={pad.l + slot * index + slot / 2} y={height - 8} textAnchor="middle" fill="#64748b" fontSize="11" fontFamily="JetBrains Mono Variable, monospace">
            {month.label}
          </text>
        ))}
      </svg>
      {active ? (
        <p className="font-mono-num mt-2 text-xs text-[#94a3b8]" role="status">
          {active.label}: expense {formatHkd(active.expense, { digits: 0 })}, income {formatHkd(active.income, { digits: 0 })}
        </p>
      ) : (
        <p className="mt-2 text-xs text-[#64748b]">Hover a bar for both amounts.</p>
      )}
    </Card>
  )
}

export function DonutCard() {
  const { donutMode, setDonutMode, donutView, setDonutView, replay } = useObsidian()
  const reduce = useReducedMotion()
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [hot, setHot] = useState<string | null>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const items = donutView === "assets" ? DATA.assets : DATA.categories
  const layout = useMemo(() => layoutPie(items, hidden, donutMode), [items, hidden, donutMode])
  const shown = useCountUp(layout.activeTotal, reduce !== true, replay + layout.activeTotal)

  function toggle(id: string) {
    setHidden((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else if (items.filter((item) => !next.has(item.id)).length > 1) next.add(id)
      return next
    })
  }

  function follow(event: MouseEvent, label: string, amount: number, percent: number) {
    const box = wrap.current?.getBoundingClientRect()
    const node = tip.current
    if (!box || !node) return
    node.style.opacity = "1"
    node.style.left = `${Math.min(box.width - 8, Math.max(8, event.clientX - box.left + 12))}px`
    node.style.top = `${Math.min(box.height - 8, Math.max(8, event.clientY - box.top - 28))}px`
    node.replaceChildren(
      Object.assign(document.createElement("strong"), { textContent: label }),
      document.createElement("br"),
      Object.assign(document.createElement("span"), {
        textContent: `${formatHkd(amount, { digits: 0 })} (${percent}%)`,
      })
    )
  }

  return (
    <Card id="comp-06" delay={260}>
      <div className="category-chart-header">
        <h2 className="category-chart-title">Expense by category</h2>
        <div className="flex flex-wrap gap-2">
          <div className="category-pill-group" role="group" aria-label="Donut dataset">
            {(["category", "assets"] as const).map((view) => (
              <button key={view} type="button" className={cn("category-pill", donutView === view && "active")} aria-pressed={donutView === view} onClick={() => { setDonutView(view); setHidden(new Set()) }}>
                {view === "category" ? "By Category" : "By Assets"}
              </button>
            ))}
          </div>
          <div className="category-pill-group" role="group" aria-label="Chart shape">
            {(["donut", "pie"] as PieMode[]).map((mode) => (
              <button key={mode} type="button" className={cn("category-pill", donutMode === mode && "active")} aria-pressed={donutMode === mode} onClick={() => setDonutMode(mode)}>
                {mode === "donut" ? "Donut" : "Pie"}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="category-chart-grid">
        <div ref={wrap} className="category-svg-wrap" onMouseLeave={() => { setHot(null); if (tip.current) tip.current.style.opacity = "0" }}>
          <svg viewBox="0 0 100 100" className={cn("category-pie-svg", !reduce && "wheel-reveal", hot && "donut-hot")} role="img" aria-label="Average expense by category" data-mode={donutMode}>
            {layout.slices.map((slice) =>
              slice.active ? (
                <path
                  key={slice.id}
                  d={slice.path}
                  fill={slice.color}
                  stroke="#1b1e26"
                  strokeWidth="1.5"
                  className={cn("pie-slice", hot === slice.id && "is-hot")}
                  onMouseMove={(event) => {
                    setHot(slice.id)
                    follow(event, slice.label, slice.value, slice.percent)
                  }}
                />
              ) : null
            )}
          </svg>
          <div className="category-center">
            <div className="category-center-label">{donutView === "assets" ? "Assets" : "Avg expense"}</div>
            <div className="category-center-value" data-testid="category-total">
              {formatHkd(shown, { digits: 0 })}
            </div>
          </div>
          <div ref={tip} className="category-tooltip" role="tooltip" />
        </div>
        <div className="category-legend">
          {layout.slices.map((slice) => (
            <button
              key={slice.id}
              type="button"
              className={cn("category-legend-item", !slice.active && "disabled", hot === slice.id && "is-hot")}
              onClick={() => toggle(slice.id)}
              onMouseEnter={() => setHot(slice.id)}
              onMouseLeave={() => setHot(null)}
            >
              <span className="category-legend-left">
                <span className="category-legend-dot" style={{ background: slice.color }} />
                <span className="category-legend-label">{slice.label}</span>
              </span>
              <span className="category-legend-val">{slice.percent}%</span>
            </button>
          ))}
        </div>
      </div>
    </Card>
  )
}

export function FlowCard() {
  const { replay, pushAudit } = useObsidian()
  const [progress, setProgress] = useState(100)
  const [running, setRunning] = useState(false)

  function simulate() {
    setRunning(true)
    setProgress(0)
    const started = performance.now()
    const tick = (now: number) => {
      const next = Math.min(100, ((now - started) / 1200) * 100)
      setProgress(next)
      if (next < 100) requestAnimationFrame(tick)
      else {
        setRunning(false)
        pushAudit("Flow simulated", "Income split across bills, spending, investments, and savings.")
      }
    }
    requestAnimationFrame(tick)
  }

  return (
    <Card id="comp-11" delay={220}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-medium text-[#e2e8f0]">Cash flow</h2>
        <button type="button" className="obs-ghost" onClick={simulate} disabled={running}>
          Simulate Flow
        </button>
      </div>
      <p className="mt-1 text-xs text-[#64748b]">Source is average income, split across four uses.</p>
      <div className="mt-4">
        <div className="flex items-center justify-between text-sm">
          <span>Income</span>
          <span className="font-mono-num">{formatHkd(DATA.averages.income, { digits: 0 })}</span>
        </div>
        <svg viewBox="0 0 320 38" className="mt-2 h-9 w-full" aria-hidden>
          <path d="M 8 8 C 80 8, 120 30, 312 30" fill="none" stroke="#76b9f0" strokeWidth="8" strokeLinecap="round" opacity="0.25" />
          <path d="M 8 8 C 80 8, 120 30, 312 30" fill="none" stroke="#56d4c8" strokeWidth="1.5" className="flow-dash" />
        </svg>
        <ul className="mt-3 space-y-2">
          {DATA.flows.map((flow) => (
            <li key={flow.id} className="flex items-center gap-3 text-sm">
              <span className="w-24 text-[#94a3b8]">{flow.label}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#13151a]">
                <span className="block h-full rounded-full bg-[#68d391]" style={{ width: `${(flow.percent * progress) / 100}%` }} />
              </span>
              <span className="obs-badge is-cyan">{Math.round((flow.percent * progress) / 100)}%</span>
            </li>
          ))}
        </ul>
      </div>
      <span className="sr-only">Replay {replay}</span>
    </Card>
  )
}

const LANES = [
  { id: "cards", label: "Credit Cards" },
  { id: "bills", label: "Bills & Subscriptions" },
  { id: "income", label: "Income & Transfers" },
] as const

export function Timeline() {
  const {
    placed,
    rangeDays,
    setRangeDays,
    selectedEventId,
    pulseEventId,
    focusEvent,
  } = useObsidian()
  const [filter, setFilter] = useState<"all" | Severity>("all")
  const [scrub, setScrub] = useState(placed.nowPct)
  const visible = placed.events.filter((event) => filter === "all" || event.severity === filter)
  const selected = placed.events.find((event) => event.id === selectedEventId) ?? null
  const startOffset = -rangeDays / 2
  const scrubDate = new Date(Date.parse(`${DATA.asOf}T00:00:00Z`) + (scrub / 100 - 0.5) * rangeDays * 86_400_000)
  const scrubLabel = scrubDate.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })

  function left(pct: number) {
    return 2 + pct * 0.96
  }

  return (
    <Card id="comp-08" delay={300}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-medium text-[#e2e8f0]">Credit timeline</h2>
        <div className="flex flex-wrap gap-2">
          <div className="category-pill-group">
            {([30, 90] as const).map((days) => (
              <button key={days} type="button" className={cn("category-pill", rangeDays === days && "active")} onClick={() => setRangeDays(days)}>
                {days}D
              </button>
            ))}
          </div>
          <div className="category-pill-group">
            {(["all", "critical", "warning", "nominal", "milestone"] as const).map((item) => (
              <button key={item} type="button" className={cn("category-pill", filter === item && "active")} onClick={() => setFilter(item)}>
                {item === "all" ? "All" : item[0]?.toUpperCase() + item.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="relative mt-4">
        {LANES.map((lane) => (
          <div key={lane.id} className="grid grid-cols-[120px_1fr] border-t border-dashed border-[#282c37] py-3">
            <p className="pr-3 text-xs text-[#94a3b8]">{lane.label}</p>
            <div className="relative h-10">
              {visible
                .filter((event) => event.lane === lane.id)
                .map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    className={cn(
                      "timeline-node",
                      `is-${event.severity}`,
                      pulseEventId === event.id && "is-pulse",
                      selectedEventId === event.id && "is-selected"
                    )}
                    style={{ left: `${left(event.positionPct)}%` }}
                    title={`${event.title} · ${event.detail}`}
                    onClick={() => focusEvent(event.id)}
                  />
                ))}
            </div>
          </div>
        ))}
        <span className="now-needle" style={{ left: `calc(120px + (100% - 120px) * ${left(placed.nowPct) / 100})` }}>
          <span className="now-badge">NOW</span>
        </span>
      </div>
      <label className="mt-3 block text-xs text-[#64748b]">
        Scrub {scrubLabel}
        <input
          type="range"
          min={0}
          max={100}
          value={scrub}
          aria-label="Timeline scrubber"
          className="mt-1 w-full"
          onChange={(event) => setScrub(Number(event.target.value))}
        />
      </label>
      <p className="sr-only">Window starts {startOffset} days from the sample date.</p>
      <div className="mt-3 rounded-lg border border-[#282c37] bg-[#16181d] px-3 py-2 text-sm">
        {selected ? (
          <p>
            <span className="text-[#e2e8f0]">{selected.title}</span>
            <span className="text-[#94a3b8]"> · {selected.detail} · {selected.date}</span>
          </p>
        ) : (
          <p className="text-[#64748b]">Select an event to inspect it.</p>
        )}
      </div>
    </Card>
  )
}

function monthCells(year: number, month: number) {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const cells: (number | null)[] = Array.from({ length: first }, () => null)
  for (let day = 1; day <= count; day += 1) cells.push(day)
  return cells
}

export function CalendarCard() {
  const { year, month } = DATA.calendarMonth
  const [cursor, setCursor] = useState<{ year: number; month: number }>({ year, month })
  const [selected, setSelected] = useState(9)
  const [added, setAdded] = useState<{ day: number; title: string; note: string }[]>([])
  const [draft, setDraft] = useState({ title: "", note: "" })
  const cells = monthCells(cursor.year, cursor.month)
  const seeded = DATA.timeline.filter((event) => event.date.startsWith(`${cursor.year}-${String(cursor.month).padStart(2, "0")}`))
  const dayEvents = (day: number) => {
    const iso = `${cursor.year}-${String(cursor.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
    return seeded.filter((event) => event.date === iso)
  }
  const agenda = selected
    ? [...dayEvents(selected).map((event) => ({ title: event.title, note: event.detail })), ...added.filter((item) => item.day === selected)]
    : []

  function shift(delta: number) {
    const date = new Date(Date.UTC(cursor.year, cursor.month - 1 + delta, 1))
    setCursor({ year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 })
    setSelected(1)
  }

  return (
    <Card id="comp-09" delay={340}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-medium text-[#e2e8f0]">
          {new Date(Date.UTC(cursor.year, cursor.month - 1, 1)).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}
        </h2>
        <div className="flex gap-2">
          <button type="button" className="obs-ghost" onClick={() => shift(-1)} aria-label="Previous month">Prev</button>
          <button type="button" className="obs-ghost" onClick={() => shift(1)} aria-label="Next month">Next</button>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center font-mono-num text-[10px] text-[#64748b]">
        {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((day, index) => (
          <button
            key={`${day ?? "x"}-${index}`}
            type="button"
            disabled={!day}
            onClick={() => day && setSelected(day)}
            className={cn(
              "h-11 rounded-lg text-xs",
              day === 9 && cursor.month === 11 && cursor.year === 2026 && "outline outline-1 outline-[#76b9f0]",
              day === selected && "border border-[#3a4050] bg-[#232732]"
            )}
          >
            {day}
            <span className="mt-0.5 flex justify-center gap-0.5">
              {day ? dayEvents(day).slice(0, 3).map((event) => (
                <span key={event.id} className={cn("size-1.5 rounded-full", event.severity === "critical" ? "bg-[#f07178]" : event.severity === "warning" ? "bg-[#ecc46b]" : "bg-[#68d391]")} />
              )) : null}
            </span>
          </button>
        ))}
      </div>
      <ul className="mt-3 space-y-1 text-sm">
        {agenda.length === 0 ? <li className="text-[#64748b]">No events on this day.</li> : null}
        {agenda.map((item) => (
          <li key={item.title + item.note} className="text-[#e2e8f0]">
            {item.title} <span className="text-[#94a3b8]">· {item.note}</span>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 grid gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (!draft.title || !selected) return
          setAdded((rows) => [...rows, { day: selected, title: draft.title, note: draft.note || "Sample note" }])
          setDraft({ title: "", note: "" })
        }}
      >
        <input aria-label="Event title" value={draft.title} onChange={(event) => setDraft((d) => ({ ...d, title: event.target.value }))} placeholder="Add a date" className="h-9 rounded-lg border border-[#282c37] bg-[#13151a] px-3 text-sm" />
        <input aria-label="Event note" value={draft.note} onChange={(event) => setDraft((d) => ({ ...d, note: event.target.value }))} placeholder="HK$ note" className="h-9 rounded-lg border border-[#282c37] bg-[#13151a] px-3 text-sm" />
        <button type="submit" className="obs-ghost justify-self-start">+ Add Date</button>
      </form>
    </Card>
  )
}

function gaugeColor(pct: number) {
  if (pct > 85) return "#f07178"
  if (pct >= 65) return "#ecc46b"
  return "#68d391"
}

export function QuotaCard() {
  const { pushAudit } = useObsidian()
  const [locked, setLocked] = useState<Record<string, boolean>>({})
  return (
    <Card id="comp-10" delay={380}>
      <h2 className="text-base font-medium text-[#e2e8f0]">Accounts</h2>
      <ul className="mt-3 space-y-3">
        {DATA.accounts.map((account, index) => {
          const pct = Math.round((account.balance / account.limit) * 100)
          const isLocked = locked[account.id] ?? false
          return (
            <li key={account.id} className="rounded-lg bg-[#16181d] px-3 py-2" title={`${formatHkd(account.balance, { digits: 0 })} of ${formatHkd(account.limit, { digits: 0 })}`}>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-mono-num text-[#94a3b8]">{account.code}</span>
                <span className="flex-1 truncate text-[#e2e8f0]">{account.name}</span>
                <button
                  type="button"
                  className="obs-ghost"
                  onClick={() => {
                    setLocked((current) => ({ ...current, [account.id]: !isLocked }))
                    pushAudit(isLocked ? "Account active" : "Account locked", account.name)
                  }}
                >
                  {isLocked ? "Locked" : "Active"}
                </button>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#13151a]">
                <div
                  className="gauge-fill h-full rounded-full"
                  style={{ width: `${Math.min(100, pct)}%`, background: gaugeColor(pct), animationDelay: `${index * 70}ms` }}
                />
              </div>
              <p className="font-mono-num mt-1 text-[11px] text-[#64748b]">{pct}%</p>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function JsonView({ value }: { value: unknown }) {
  const text = JSON.stringify(value, null, 2)
  const parts = text.split(/("(?:\\.|[^"\\])*"|true|false|null|-?\d+(?:\.\d+)?)/g)
  return (
    <pre className="font-mono-num overflow-auto text-[11px] leading-relaxed text-[#94a3b8]">
      {parts.map((part, index) => {
        const next = parts[index + 1] ?? ""
        let cls = ""
        if (part.startsWith('"') && next.trimStart().startsWith(":")) cls = "text-[#76b9f0]"
        else if (part.startsWith('"')) cls = "text-[#68d391]"
        else if (part === "true" || part === "false" || part === "null") cls = "text-[#a78bfa]"
        else if (/^-?\d/.test(part)) cls = "text-[#e59960]"
        return (
          <span key={`${part}-${index}`} className={cls}>
            {part}
          </span>
        )
      })}
    </pre>
  )
}

export function Ledger() {
  const { extraLedger } = useObsidian()
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("All")
  const [open, setOpen] = useState<LedgerRow | null>(null)
  const [copied, setCopied] = useState(false)
  const rows = [...extraLedger, ...DATA.ledger].filter((row) => {
    const needle = query.trim().toLowerCase()
    const matchesText = !needle || `${row.title} ${row.category}`.toLowerCase().includes(needle)
    return matchesText && (status === "All" || row.status === status)
  })
  return (
    <Card id="comp-12" delay={420}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-medium text-[#e2e8f0]">Ledger</h2>
        <input
          aria-label="Search ledger"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search"
          className="h-9 rounded-lg border border-[#282c37] bg-[#13151a] px-3 text-sm"
        />
      </div>
      <div className="mt-3 flex gap-1">
        {["All", "Posted", "Settled", "Logged"].map((item) => (
          <button key={item} type="button" className={cn("category-pill", status === item && "active")} onClick={() => setStatus(item)}>
            {item}
          </button>
        ))}
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="font-mono-num text-[11px] text-[#64748b]">
            <tr>
              <th className="py-2">When</th>
              <th>Title</th>
              <th>Category</th>
              <th>Status</th>
              <th className="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-[#282c37] hover:shadow-[-2px_0_0_#e59960]" onClick={() => setOpen(row)}>
                <td className="font-mono-num py-2 text-[#94a3b8]">{row.timestamp}</td>
                <td>{row.title}</td>
                <td className="text-[#94a3b8]">{row.category}</td>
                <td>{row.status}</td>
                <td className="font-mono-num text-right">{formatHkd(row.amount, { signed: true, digits: 0 })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open ? (
        <aside className="fixed top-0 right-0 z-40 flex h-svh w-[min(420px,100vw)] flex-col border-l border-[#282c37] bg-[#13151a] p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base text-[#e2e8f0]">{open.title}</h3>
            <button type="button" className="obs-ghost" onClick={() => setOpen(null)}>Close</button>
          </div>
          <p className="mt-2 text-sm text-[#94a3b8]">{open.category} · {open.status}</p>
          <div className="mt-4 flex-1 overflow-auto rounded-lg border border-[#282c37] bg-[#16181d] p-3">
            <JsonView value={open} />
          </div>
          <button
            type="button"
            className="obs-ghost mt-3"
            onClick={() => {
              void navigator.clipboard?.writeText(JSON.stringify(open, null, 2)).then(
                () => setCopied(true),
                () => setCopied(false)
              )
            }}
          >
            {copied ? "Copied" : "Copy JSON"}
          </button>
        </aside>
      ) : null}
    </Card>
  )
}

export function ObsidianBoard({ view }: { view: "ready" | "loading" | "empty" }) {
  const { replay } = useObsidian()
  if (view === "loading") {
    return (
      <div className="grid gap-4">
        <PanelSkeleton className="h-24" />
        <PanelSkeleton className="h-36" />
        <PanelSkeleton className="h-64" />
      </div>
    )
  }
  if (view === "empty") {
    return (
      <Card>
        <PanelEmpty title="No data yet" detail="Sample months, bills, and cards will show here." />
      </Card>
    )
  }
  return (
    <div key={replay} className="flex flex-col gap-5">
      <HealthBanner />
      <KpiRow />
      <div className="grid gap-5 lg:grid-cols-12">
        <AreaChart />
        <Guardrails />
      </div>
      <ComboChart />
      <div className="grid gap-5 lg:grid-cols-2">
        <FlowCard />
        <DonutCard />
      </div>
      <Timeline />
      <div className="grid gap-5 lg:grid-cols-2">
        <CalendarCard />
        <QuotaCard />
      </div>
      <Ledger />
    </div>
  )
}

export type { PlacedEvent }
