import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronDown } from "lucide-react"
import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { CycleToggle } from "@/components/os/CycleToggle.tsx"
import { FilterDropdown } from "@/components/os/FilterDropdown.tsx"
import { EMPTY_IB_PORTFOLIO, IB_PORTFOLIO } from "@/os/dummy.ts"
import { CountUp } from "@/os/CountUp.tsx"
import { formatHkdInt, formatMonthYear, formatQuote, formatSignedHkdInt, toIsoDate } from "@/os/format.ts"
import { smoothCurvePath } from "@/os/logic.ts"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

export function InvestmentPage() {
  const os = useOs()
  const data = os.supabaseEnabled ? EMPTY_IB_PORTFOLIO : IB_PORTFOLIO
  const cfg = data.perfRanges[os.ibPerfRange]
  const latest = cfg.points[cfg.points.length - 1]
  const wrapRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 680, h: 220 })
  const [hover, setHover] = useState<{ idx: number; leftPx: number } | null>(null)
  const [sortKey, setSortKey] = useState<"symbol" | "marketValueHKD" | "dailyPnlHKD" | "unrealizedPnlHKD" | "totalPct">("marketValueHKD")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")
  const [expandedSymbol, setExpandedSymbol] = useState<string | null>(null)
  const totalMV = data.positions.reduce((sum, p) => sum + p.marketValueHKD, 0)
  const positions = data.positions
    .map((p) => ({ ...p, totalPct: totalMV > 0 ? (p.marketValueHKD / totalMV) * 100 : 0 }))
    .filter((p) => {
      if (os.ibPosMarket !== "All" && p.market !== os.ibPosMarket) return false
      const q = os.ibPosSearch.trim().toLowerCase()
      if (q && !p.symbol.toLowerCase().includes(q) && !p.name.toLowerCase().includes(q)) return false
      return true
    })
    .sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1
      if (sortKey === "symbol") return a.symbol.localeCompare(b.symbol) * dir
      return ((Number(a[sortKey]) || 0) - (Number(b[sortKey]) || 0)) * dir
    })
  const sumMV = positions.reduce((sum, p) => sum + p.marketValueHKD, 0)
  const sumDay = positions.reduce((sum, p) => sum + p.dailyPnlHKD, 0)
  const sumUnr = positions.reduce((sum, p) => sum + p.unrealizedPnlHKD, 0)
  const sumPct = positions.reduce((sum, p) => sum + p.totalPct, 0)

  function toggleSort(key: typeof sortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    else {
      setSortKey(key)
      setSortDir(key === "symbol" ? "asc" : "desc")
    }
  }

  function sortMark(key: typeof sortKey) {
    if (sortKey !== key) return ""
    return sortDir === "desc" ? "↓" : "↑"
  }

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const measure = () =>
      setSize({
        w: Math.max(300, Math.round(el.clientWidth || 680)),
        h: Math.max(190, Math.round(el.clientHeight || 220)),
      })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const chart = useMemo(() => {
    const w = size.w
    const h = size.h
    const padL = 42
    const padR = 14
    const padT = 14
    const padB = 26
    const plotW = w - padL - padR
    const plotH = h - padT - padB
    const vals = cfg.points.map((p) => p.ret)
    const minV = Math.min(-5, Math.floor(Math.min(...vals) / 5) * 5)
    const maxV = Math.max(10, Math.ceil(Math.max(...vals) / 5) * 5 + 5)
    const spanV = Math.max(1, maxV - minV)
    const mapY = (v: number) => padT + ((maxV - v) / spanV) * plotH
    const zeroY = mapY(0)
    const pts = cfg.points.map((p, i) => ({
      x: +(padL + (i / Math.max(1, cfg.points.length - 1)) * plotW).toFixed(1),
      y: +mapY(p.ret).toFixed(1),
      d: p,
    }))
    const curve = smoothCurvePath(pts)
    const area = pts.length
      ? `${curve} L ${pts[pts.length - 1]?.x} ${zeroY.toFixed(1)} L ${pts[0]?.x} ${zeroY.toFixed(1)} Z`
      : ""
    const ticks = Array.from({ length: 5 }, (_, i) => maxV - (spanV / 4) * i)
    const uid = `ibc${os.ibPerfRange}`
    const labelStep = w < 420 && pts.length > 6 ? 2 : 1
    return { w, h, padL, padR, padT, padB, plotW, plotH, pts, curve, area, zeroY, ticks, uid, labelStep }
  }, [cfg, os.ibPerfRange, size])

  const selectedIso = toIsoDate(new Date(os.ibCalYear, os.ibCalMonth, os.ibCalSelectedDay))
  const dayTrades = data.tradesByDate[selectedIso] ?? []
  const dayPnl = dayTrades.reduce((s, t) => s + t.pnl, 0)
  const monthKeys = Object.keys(data.tradesByDate).filter((iso) => iso.startsWith(`${os.ibCalYear}-${String(os.ibCalMonth + 1).padStart(2, "0")}`))
  const monthPnl = monthKeys.flatMap((k) => data.tradesByDate[k] ?? []).reduce((s, t) => s + t.pnl, 0)
  const first = new Date(os.ibCalYear, os.ibCalMonth, 1)
  const pad = first.getDay()
  const dim = new Date(os.ibCalYear, os.ibCalMonth + 1, 0).getDate()
  const cells: (number | null)[] = [...Array(pad).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)]
  const hovered = hover ? chart.pts[hover.idx] : null

  function scrubAt(clientX: number) {
    const wrap = wrapRef.current
    const hit = wrap?.querySelector("#ib-hit-rect")
    if (!wrap || !hit) return
    const rect = hit.getBoundingClientRect()
    if (!rect.width) return
    const relX = Math.max(0, Math.min(rect.width, clientX - rect.left))
    const idx = Math.min(chart.pts.length - 1, Math.round((relX / rect.width) * (chart.pts.length - 1)))
    const wRect = wrap.getBoundingClientRect()
    const leftPx = Math.min(wRect.width - 205, Math.max(8, clientX - wRect.left + 12))
    setHover({ idx, leftPx })
  }

  return (
    <main className="mx-auto w-full max-w-[1540px] flex-1 space-y-5 p-3.5 pb-24 sm:p-6 lg:pb-6">
      <PageTitle />
      {os.supabaseEnabled && data.positions.length === 0 ? (
        <section
          aria-label="Brokerage sync status"
          className="init-reveal flex items-start gap-3 rounded-xl border border-accent-blue/35 bg-accent-blue/[0.07] px-4 py-3 text-xs text-[#cbd5e1]"
          style={{ animationDelay: "0.02s" }}
        >
          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent-blue" />
          <div>
            <span className="font-semibold text-white">Brokerage sync not connected.</span>{" "}
            Live portfolio holdings and trade fills are not synced from IBKR yet — cash deposits and withdrawals are still tracked in your ledger.
          </div>
        </section>
      ) : null}
      <section className="init-reveal saas-card card-tone-green space-y-4 p-4 sm:space-y-5 sm:p-5" style={{ animationDelay: "0.05s" }}>
        <div className="border-b border-subtle pb-3">
          <h2 className="text-base font-semibold text-white">Portfolio Summary</h2>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {[
            { label: "Net Liq Value", value: data.nlv, format: "hkd" as const, cls: "text-white", glow: "rgba(118, 185, 240, 0.14)" },
            { label: "Total Deposit", value: data.deposit, format: "hkd" as const, cls: "text-white", glow: "rgba(167, 139, 250, 0.13)" },
            { label: "Total PnL", value: data.totalPnl, format: "signed-hkd" as const, cls: "text-accent-green", glow: "rgba(104, 211, 145, 0.16)" },
            { label: "Win Rate %", value: data.winRate, format: "percent" as const, cls: "text-white", glow: "rgba(86, 212, 200, 0.14)" },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="premium-well flex flex-col justify-between gap-2 rounded-xl border border-subtle p-2.5 transition-colors hover:border-strong sm:p-3"
              style={{ ["--well-glow" as string]: kpi.glow }}
            >
              <div className="flex h-5 items-center justify-center text-center">
                <span className="text-[11px] font-medium leading-tight text-[#94a3b8] sm:text-xs">{kpi.label}</span>
              </div>
              <div className="flex h-10 items-center justify-center rounded-lg border border-subtle/80 bg-gradient-to-b from-[#202532]/90 to-[#161922]/95 px-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] sm:h-12">
                <CountUp value={kpi.value} format={kpi.format} className={cn("whitespace-nowrap font-mono text-sm font-semibold leading-none tracking-tight tabular-nums sm:text-base lg:text-lg", kpi.cls)} />
              </div>
            </div>
          ))}
        </div>
        <div
          className="premium-well space-y-3 rounded-xl border border-subtle p-3.5 sm:p-4"
          style={{ ["--well-glow" as string]: (latest?.ret ?? 0) >= 0 ? "rgba(104, 211, 145, 0.1)" : "rgba(240, 113, 120, 0.1)" }}
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-white">Performance Trend</div>
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 font-mono tabular-nums">
                <span className={cn("text-2xl font-bold tracking-tight sm:text-3xl", (latest?.ret ?? 0) >= 0 ? "text-accent-green" : "text-accent-red")}>
                  ({(latest?.ret ?? 0) >= 0 ? "+" : ""}{(latest?.ret ?? 0).toFixed(2)}%)
                </span>
                <span className={cn("text-xs font-semibold", (latest?.pnl ?? 0) >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(latest?.pnl ?? 0)}</span>
                <span className="text-[11px] text-[#64748b]">{cfg.label}</span>
              </div>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
              <CycleToggle
                value={os.ibPerfRange}
                options={[
                  { value: "1M", label: "1M", toneClass: "font-semibold text-accent-green" },
                  { value: "3M", label: "3M", toneClass: "font-semibold text-accent-green" },
                  { value: "YTD", label: "YTD", toneClass: "font-semibold text-accent-green" },
                  { value: "1Y", label: "1Y", toneClass: "font-semibold text-accent-green" },
                ]}
                ariaLabel="Performance period"
                className="self-start bg-surface font-mono sm:self-end"
                onChange={os.setIbPerfRange}
              />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-[#94a3b8] sm:text-[11px]">
                <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-2.5 bg-accent-green" />Profit (&gt;0%)</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-2.5 bg-accent-red" />Drawdown (&lt;0%)</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 border-t border-dashed border-[#94a3b8]" />0% Base</span>
              </div>
            </div>
          </div>
          <div ref={wrapRef} className="relative h-[215px] w-full select-none sm:h-[230px]">
            <svg className="h-full w-full overflow-visible" viewBox={`0 0 ${chart.w} ${chart.h}`}>
              <defs>
                <clipPath id={`${chart.uid}-above`}><rect x="0" y="0" width={chart.w} height={chart.zeroY} /></clipPath>
                <clipPath id={`${chart.uid}-below`}><rect x="0" y={chart.zeroY} width={chart.w} height={Math.max(0, chart.h - chart.zeroY)} /></clipPath>
                <linearGradient id={`${chart.uid}-gPos`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#68d391" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#68d391" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id={`${chart.uid}-gNeg`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f07178" stopOpacity="0.04" />
                  <stop offset="100%" stopColor="#f07178" stopOpacity="0.28" />
                </linearGradient>
              </defs>
              {chart.ticks.map((tv) => {
                const ty = chart.padT + ((chart.ticks[0]! - tv) / Math.max(1, chart.ticks[0]! - chart.ticks[chart.ticks.length - 1]!)) * chart.plotH
                const lbl = `${tv > 0 ? "+" : ""}${Math.round(tv)}%`
                return (
                  <g key={tv}>
                    <line x1={chart.padL} y1={ty} x2={chart.w - chart.padR} y2={ty} stroke="#282c37" strokeDasharray="3 3" />
                    <text x="2" y={ty + 3.5} fontSize="10" fontFamily="JetBrains Mono, ui-monospace, monospace" fill={tv < 0 ? "#f07178" : "#64748b"}>{lbl}</text>
                  </g>
                )
              })}
              <line x1={chart.padL} y1={chart.zeroY} x2={chart.w - chart.padR} y2={chart.zeroY} stroke="#64748b" strokeWidth="1" strokeDasharray="4 3" />
              <path d={chart.area} fill={`url(#${chart.uid}-gPos)`} clipPath={`url(#${chart.uid}-above)`} />
              <path d={chart.area} fill={`url(#${chart.uid}-gNeg)`} clipPath={`url(#${chart.uid}-below)`} />
              <path d={chart.curve} fill="none" stroke="#68d391" strokeWidth="2.5" strokeLinecap="round" clipPath={`url(#${chart.uid}-above)`} style={{ filter: "drop-shadow(0 3px 8px rgba(104, 211, 145, 0.4))" }} />
              <path d={chart.curve} fill="none" stroke="#f07178" strokeWidth="2.5" strokeLinecap="round" clipPath={`url(#${chart.uid}-below)`} style={{ filter: "drop-shadow(0 3px 8px rgba(240, 113, 120, 0.4))" }} />
              {chart.pts.map((pt, idx) => (
                <g key={pt.d.date}>
                  <circle cx={pt.x} cy={pt.y} r="3.4" fill="#16181d" stroke={pt.d.ret >= 0 ? "#68d391" : "#f07178"} strokeWidth="2" />
                  {idx % chart.labelStep === 0 || idx === chart.pts.length - 1 ? (
                    <text x={pt.x} y={chart.h - 6} textAnchor="middle" fontSize="10" fontFamily="JetBrains Mono, ui-monospace, monospace" fill="#64748b">{pt.d.date}</text>
                  ) : null}
                </g>
              ))}
              {hovered ? (
                <line x1={hovered.x} x2={hovered.x} y1={chart.padT} y2={chart.h - chart.padB} stroke="#3a4050" strokeWidth="1.2" strokeDasharray="3 3" />
              ) : null}
              <rect
                id="ib-hit-rect"
                x={chart.padL}
                y={chart.padT}
                width={chart.plotW}
                height={chart.plotH}
                fill="transparent"
                className="cursor-crosshair"
                onMouseMove={(e) => scrubAt(e.clientX)}
                onMouseLeave={() => setHover(null)}
                onTouchStart={(e) => { const t = e.touches[0]; if (t) scrubAt(t.clientX) }}
                onTouchMove={(e) => { const t = e.touches[0]; if (t) scrubAt(t.clientX) }}
              />
            </svg>
            {hovered && hover ? (
              <div className="pointer-events-none absolute z-30 min-w-[195px] rounded-xl border border-strong bg-chrome/95 p-3 text-xs shadow-2xl backdrop-blur-md" style={{ top: 8, left: hover.leftPx }}>
                <div className="mb-2 border-b border-subtle pb-1.5 font-mono text-[11px] text-[#94a3b8]">{hovered.d.date}</div>
                <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
                  <div className="flex justify-between gap-4"><span>Return %</span><span className={cn("font-semibold", hovered.d.ret >= 0 ? "text-accent-green" : "text-accent-red")}>{hovered.d.ret >= 0 ? "+" : ""}{hovered.d.ret.toFixed(2)}%</span></div>
                  <div className="flex justify-between gap-4"><span className="text-[#94a3b8]">Period PnL</span><span className={cn("font-semibold", hovered.d.pnl >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(hovered.d.pnl)}</span></div>
                  <div className="flex justify-between gap-4 border-t border-subtle pt-1"><span className="text-[#94a3b8]">Net Liq Value</span><span className="font-semibold text-white">{formatHkdInt(hovered.d.nlv)}</span></div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section className="init-reveal saas-card card-tone-blue space-y-4 p-4 sm:p-5" style={{ animationDelay: "0.14s" }}>
        <div className="flex flex-col justify-between gap-3 border-b border-subtle pb-3.5 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-white">My Positions</h2>
              <span className="rounded badge-blue px-2 py-0.5 font-mono text-[10px]">{positions.length} Holdings</span>
            </div>
            <p className="mt-0.5 hidden text-xs text-[#64748b] sm:block">Live holdings valuation, daily movement, average cost & unrealized performance (click headers to sort)</p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center lg:w-auto">
            <div className="relative w-full sm:w-52">
              <svg className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64748b]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input value={os.ibPosSearch} onChange={(e) => os.setIbPosSearch(e.target.value)} placeholder="Filter symbol..." className="w-full rounded-lg border border-subtle bg-canvas py-1.5 pr-2.5 pl-8 text-xs text-white placeholder-[#64748b] focus:border-strong focus:outline-none" />
            </div>
            <CycleToggle
              value={os.ibPosMarket}
              options={[
                { value: "All", label: "All" },
                { value: "US", label: "US" },
                { value: "HK", label: "HK" },
                { value: "ETF", label: "ETF" },
              ]}
              ariaLabel="Filter by market"
              className="font-mono"
              onChange={os.setIbPosMarket}
            />
          </div>
        </div>
        <div className="space-y-3 md:hidden">
          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
            <span className="text-[#64748b]">Tap any holding for details</span>
            <FilterDropdown
              value={sortKey}
              options={[
                { value: "marketValueHKD", label: "Sort: Market Value" },
                { value: "dailyPnlHKD", label: "Sort: Daily PnL" },
                { value: "unrealizedPnlHKD", label: "Sort: Unrealized PnL" },
                { value: "totalPct", label: "Sort: Total %" },
                { value: "symbol", label: "Sort: Symbol" },
              ]}
              ariaLabel="Sort positions"
              highlightNonDefault={false}
              menuAlign="right"
              buttonClassName="px-2 py-1 text-[11px] text-[#e2e8f0]"
              onChange={(next) => setSortKey(next as typeof sortKey)}
            />
          </div>
          {positions.length === 0 ? (
            <div className="rounded-xl border border-subtle bg-canvas px-4 py-8 text-center font-mono text-xs text-[#7c8ea6]">
              No holdings match your current filter.
            </div>
          ) : (
            positions.map((p) => {
              const isOpen = expandedSymbol === p.symbol
              const costBasis = p.avgPrice * p.qty
              const priceReturnPct = p.avgPrice > 0 ? ((p.lastPrice - p.avgPrice) / p.avgPrice) * 100 : 0
              return (
                <button
                  key={p.symbol}
                  type="button"
                  aria-expanded={isOpen}
                  className={cn(
                    "w-full cursor-pointer space-y-2.5 rounded-xl border bg-canvas p-3 text-left transition-colors",
                    isOpen ? "border-strong bg-elevated/40" : "border-subtle hover:border-strong"
                  )}
                  onClick={() => setExpandedSymbol((prev) => (prev === p.symbol ? null : p.symbol))}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-sm font-semibold text-white">{p.symbol}</span>
                        <span className="rounded border border-subtle bg-elevated px-1.5 py-0.5 font-mono text-[9px] text-[#94a3b8]">{p.market}</span>
                        <ChevronDown className={cn("h-3.5 w-3.5 text-[#7c8ea6] transition-transform duration-150", isOpen && "rotate-180 text-white")} />
                      </div>
                      <div className="truncate text-[11px] text-[#7c8ea6]">{p.name}</div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="text-sm font-semibold text-white">{formatHkdInt(p.marketValueHKD)}</div>
                      <div className="text-[10px] text-[#94a3b8]">{p.totalPct.toFixed(1)}% of port</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-t border-subtle/70 pt-2 font-mono text-[11px] tabular-nums">
                    <div><div className="text-[10px] text-[#7c8ea6]">Qty / Last</div><div className="text-white">{p.qty} · {formatQuote(p.ccy, p.lastPrice)}</div></div>
                    <div className="text-center"><div className="text-[10px] text-[#7c8ea6]">Daily PnL</div><div className={cn("font-semibold", p.dailyPnlHKD >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(p.dailyPnlHKD)}</div></div>
                    <div className="text-right"><div className="text-[10px] text-[#7c8ea6]">Unrealized</div><div className={cn("font-semibold", p.unrealizedPnlHKD >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(p.unrealizedPnlHKD)}</div></div>
                  </div>
                  {isOpen ? (
                    <div className="grid grid-cols-3 gap-2 rounded-lg border border-subtle/80 bg-surface/80 p-2.5 font-mono text-[11px] tabular-nums">
                      <div>
                        <div className="text-[10px] text-[#7c8ea6]">Avg Cost</div>
                        <div className="text-[#e2e8f0]">{formatQuote(p.ccy, p.avgPrice)}</div>
                      </div>
                      <div className="text-center">
                        <div className="text-[10px] text-[#7c8ea6]">Cost Basis</div>
                        <div className="text-[#e2e8f0]">{formatQuote(p.ccy, costBasis)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-[#7c8ea6]">Return</div>
                        <div className={cn("font-semibold", priceReturnPct >= 0 ? "text-accent-green" : "text-accent-red")}>
                          {priceReturnPct >= 0 ? "+" : ""}{priceReturnPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  ) : null}
                </button>
              )
            })
          )}
          <div className="flex items-center justify-between rounded-xl border border-strong bg-surface p-3 font-mono text-xs tabular-nums">
            <span className="font-semibold text-[#94a3b8]">Totals ({positions.length})</span>
            <span className="font-bold text-white">{formatHkdInt(sumMV)}</span>
            <span className={cn("font-bold", sumUnr >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(sumUnr)}</span>
          </div>
        </div>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-subtle text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                <th className="py-2.5 pr-3 pl-3">
                  <button type="button" className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-white" onClick={() => toggleSort("symbol")}>Symbol <span className="font-mono text-[10px]">{sortMark("symbol")}</span></button>
                </th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Avg Price</th>
                <th className="px-3 py-2.5 text-right">Last Price</th>
                <th className="px-3 py-2.5 text-right">
                  <button type="button" className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-white" onClick={() => toggleSort("marketValueHKD")}>Market Value <span className="font-mono text-[10px]">{sortMark("marketValueHKD")}</span></button>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <button type="button" className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-white" onClick={() => toggleSort("dailyPnlHKD")}>Daily PnL <span className="font-mono text-[10px]">{sortMark("dailyPnlHKD")}</span></button>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <button type="button" className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-white" onClick={() => toggleSort("unrealizedPnlHKD")}>Unrealized PnL <span className="font-mono text-[10px]">{sortMark("unrealizedPnlHKD")}</span></button>
                </th>
                <th className="py-2.5 pr-2 pl-3 text-right">
                  <button type="button" className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-white" onClick={() => toggleSort("totalPct")}>Total % <span className="font-mono text-[10px]">{sortMark("totalPct")}</span></button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle/60 text-xs">
              {positions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center font-mono text-xs text-[#7c8ea6]">
                    No holdings match your current filter.
                  </td>
                </tr>
              ) : (
                positions.map((p) => {
                  return (
                    <tr key={p.symbol} className="transition-colors hover:bg-elevated/50">
                      <td className="py-3 pr-3 pl-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-white">{p.symbol}</span>
                          <span className="rounded border border-subtle bg-elevated px-1.5 py-0.5 font-mono text-[9px] text-[#94a3b8]">{p.market}</span>
                        </div>
                        <div className="max-w-[200px] truncate text-[11px] text-[#7c8ea6]">{p.name}</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[#e2e8f0] tabular-nums">{p.qty.toLocaleString()}</td>
                      <td className="px-3 py-3 text-right font-mono text-[#94a3b8] tabular-nums">{formatQuote(p.ccy, p.avgPrice)}</td>
                      <td className="px-3 py-3 text-right font-mono text-white tabular-nums">{formatQuote(p.ccy, p.lastPrice)}</td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-white tabular-nums">{formatHkdInt(p.marketValueHKD)}</td>
                      <td className={cn("px-3 py-3 text-right font-mono font-semibold tabular-nums", p.dailyPnlHKD >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(p.dailyPnlHKD)}</td>
                      <td className={cn("px-3 py-3 text-right font-mono font-semibold tabular-nums", p.unrealizedPnlHKD >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(p.unrealizedPnlHKD)}</td>
                      <td className="py-3 pr-2 pl-3 text-right font-mono text-[#94a3b8] tabular-nums">{p.totalPct.toFixed(1)}%</td>
                    </tr>
                  )
                })
              )}
            </tbody>
            <tfoot className="border-t border-strong bg-gradient-to-r from-[#222838]/85 via-[#1a1f2b]/85 to-[#161a24]/85 font-mono text-xs">
              <tr>
                <td colSpan={4} className="py-2.5 pr-3 pl-3 font-semibold text-[#94a3b8]">Filtered Totals</td>
                <td className="px-3 py-2.5 text-right font-bold text-white tabular-nums">{formatHkdInt(sumMV)}</td>
                <td className={cn("px-3 py-2.5 text-right font-bold tabular-nums", sumDay >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(sumDay)}</td>
                <td className={cn("px-3 py-2.5 text-right font-bold tabular-nums", sumUnr >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(sumUnr)}</td>
                <td className="py-2.5 pr-2 pl-3 text-right font-bold text-white tabular-nums">{sumPct.toFixed(1)}%</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section className="init-reveal saas-card card-tone-purple space-y-4 p-4 sm:p-5" style={{ animationDelay: "0.22s" }}>
        <div className="flex flex-col justify-between gap-2.5 border-b border-subtle pb-3.5 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-white">Trading Calendar</h2>
              <span className="rounded badge-purple px-2 py-0.5 font-mono text-[10px]">Daily Realized PnL</span>
            </div>
            <p className="mt-0.5 hidden text-xs text-[#64748b] sm:block">Select any trading day to inspect executed fills and review monthly performance below</p>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-xs">
            <button type="button" className="rounded-lg border border-subtle bg-elevated px-2 py-1" onClick={() => { const d = new Date(os.ibCalYear, os.ibCalMonth - 1, 1); os.setIbCalYear(d.getFullYear()); os.setIbCalMonth(d.getMonth()) }}>‹</button>
            <span className="min-w-[116px] text-center font-semibold text-white">{formatMonthYear(os.ibCalYear, os.ibCalMonth)}</span>
            <button type="button" className="rounded-lg border border-subtle bg-elevated px-2 py-1" onClick={() => { const d = new Date(os.ibCalYear, os.ibCalMonth + 1, 1); os.setIbCalYear(d.getFullYear()); os.setIbCalMonth(d.getMonth()) }}>›</button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center font-mono text-[10px] text-[#64748b] uppercase">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d) => <div key={d}>{d}</div>)}</div>
        <div className="grid grid-cols-7 gap-1 font-mono text-xs">
          {cells.map((day, i) => {
            if (!day) return <div key={`e${i}`} className="min-h-[40px]" />
            const iso = toIsoDate(new Date(os.ibCalYear, os.ibCalMonth, day))
            const trades = data.tradesByDate[iso]
            const pnl = (trades ?? []).reduce((s, t) => s + t.pnl, 0)
            return (
              <button
                key={iso}
                type="button"
                className={cn(
                  "min-h-[40px] rounded-lg border px-1 py-1 text-left transition-all",
                  os.ibCalSelectedDay === day
                    ? "border-accent-green bg-gradient-to-br from-[#27313d] to-[#1c222e] ring-1 ring-accent-green/45"
                    : pnl > 0
                      ? "border-accent-green/35 bg-gradient-to-br from-accent-green/[0.15] to-canvas hover:border-accent-green/60"
                      : pnl < 0
                        ? "border-accent-red/35 bg-gradient-to-br from-accent-red/[0.15] to-canvas hover:border-accent-red/60"
                        : "border-subtle bg-canvas hover:border-strong",
                  pnl > 0 && "text-accent-green",
                  pnl < 0 && "text-accent-red"
                )}
                onClick={() => os.setIbCalSelectedDay(day)}
              >
                <div>{day}</div>
                {trades ? <div className="text-[9px]">{formatSignedHkdInt(pnl)}</div> : null}
              </button>
            )
          })}
        </div>
        <div className="rounded-xl border border-subtle bg-canvas p-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-[#94a3b8]">Executions for <strong className="font-mono text-white">{selectedIso}</strong></span>
            <span className="font-mono text-xs tabular-nums">{formatSignedHkdInt(dayPnl)}</span>
          </div>
          <div className="space-y-1.5 text-xs">
            {dayTrades.length === 0 ? <div className="text-[#64748b]">0 trades</div> : dayTrades.map((t, i) => (
              <div key={`${t.symbol}-${i}`} className="flex items-center justify-between rounded-lg border border-subtle bg-surface px-3 py-1.5">
                <span className="font-mono text-white">{t.side} {t.symbol} × {t.qty}</span>
                <span className={cn("font-mono", t.pnl >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(t.pnl)}</span>
              </div>
            ))}
          </div>
        </div>
        <div
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 font-mono shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
            monthPnl >= 0
              ? "border-accent-green/35 bg-gradient-to-r from-accent-green/[0.14] via-[#1c2329]/85 to-[#171a23]/95"
              : "border-accent-red/35 bg-gradient-to-r from-accent-red/[0.15] via-[#261d25]/85 to-[#171a23]/95"
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className={cn("h-2 w-2 shrink-0 rounded-full", monthPnl >= 0 ? "bg-accent-green" : "bg-accent-red")} />
            <span className="truncate text-xs font-semibold tracking-wider text-[#94a3b8] uppercase">{formatMonthYear(os.ibCalYear, os.ibCalMonth)} · Month PnL</span>
          </div>
          <div className={cn("shrink-0 text-base font-bold tabular-nums sm:text-lg", monthPnl >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(monthPnl)}</div>
        </div>
      </section>
    </main>
  )
}
