import { useMemo, useState } from "react"
import { PageTitle } from "@/components/ledger/PageTitle.tsx"
import { IB_PORTFOLIO } from "@/os/dummy.ts"
import { CountUp } from "@/os/CountUp.tsx"
import { formatHkdInt, formatMonthYear, formatSignedHkdInt, toIsoDate } from "@/os/format.ts"
import { smoothCurvePath } from "@/os/logic.ts"
import { useOs } from "@/os/store.tsx"
import type { IbMarket, IbPerfRange } from "@/os/types.ts"
import { cn } from "@/lib/utils.ts"

export function InvestmentPage() {
  const os = useOs()
  const data = IB_PORTFOLIO
  const cfg = data.perfRanges[os.ibPerfRange]
  const latest = cfg.points[cfg.points.length - 1]
  const [hover, setHover] = useState<number | null>(null)
  const positions = data.positions.filter((p) => {
    if (os.ibPosMarket !== "All" && p.market !== os.ibPosMarket) return false
    const q = os.ibPosSearch.trim().toLowerCase()
    if (q && !`${p.symbol} ${p.name}`.toLowerCase().includes(q)) return false
    return true
  })

  const chart = useMemo(() => {
    const w = 1100
    const h = 225
    const padL = 42
    const padR = 14
    const padT = 14
    const padB = 26
    const plotW = w - padL - padR
    const plotH = h - padT - padB
    const vals = cfg.points.map((p) => p.ret)
    const minV = Math.min(-5, Math.floor(Math.min(...vals) / 5) * 5)
    const maxV = Math.max(10, Math.ceil(Math.max(...vals) / 5) * 5 + 5)
    const span = Math.max(1, maxV - minV)
    const pts = cfg.points.map((p, i) => ({
      x: padL + (i / Math.max(1, cfg.points.length - 1)) * plotW,
      y: padT + ((maxV - p.ret) / span) * plotH,
      d: p,
    }))
    return { w, h, pts, curve: smoothCurvePath(pts), zeroY: padT + ((maxV - 0) / span) * plotH }
  }, [cfg])

  const selectedIso = toIsoDate(new Date(os.ibCalYear, os.ibCalMonth, os.ibCalSelectedDay))
  const dayTrades = data.tradesByDate[selectedIso] ?? []
  const dayPnl = dayTrades.reduce((s, t) => s + t.pnl, 0)
  const monthKeys = Object.keys(data.tradesByDate).filter((iso) => iso.startsWith(`${os.ibCalYear}-${String(os.ibCalMonth + 1).padStart(2, "0")}`))
  const monthPnl = monthKeys.flatMap((k) => data.tradesByDate[k] ?? []).reduce((s, t) => s + t.pnl, 0)
  const first = new Date(os.ibCalYear, os.ibCalMonth, 1)
  const pad = first.getDay()
  const dim = new Date(os.ibCalYear, os.ibCalMonth + 1, 0).getDate()
  const cells: (number | null)[] = [...Array(pad).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)]
  const hovered = hover !== null ? chart.pts[hover] : null

  return (
    <main className="mx-auto w-full max-w-[1540px] flex-1 space-y-5 p-3.5 pb-24 sm:p-6 lg:pb-6">
      <PageTitle title="Investment" />
      <section className="init-reveal saas-card space-y-4 p-4 sm:space-y-5 sm:p-5" style={{ animationDelay: "0.05s" }}>
        <div className="border-b border-subtle pb-3">
          <h2 className="text-base font-semibold text-white">Portfolio Summary</h2>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {[
            { label: "Net Liq Value", value: data.nlv, format: "hkd" as const, cls: "text-white" },
            { label: "Total Deposit", value: data.deposit, format: "hkd" as const, cls: "text-white" },
            { label: "Total PnL", value: data.totalPnl, format: "signed-hkd" as const, cls: "text-accent-green" },
            { label: "Win Rate %", value: data.winRate, format: "percent" as const, cls: "text-white" },
          ].map((kpi) => (
            <div key={kpi.label} className="flex flex-col justify-between gap-2 rounded-xl border border-subtle bg-canvas p-2.5 hover:border-strong sm:p-3">
              <div className="flex h-5 items-center justify-center text-center">
                <span className="text-[11px] font-medium leading-tight text-[#94a3b8] sm:text-xs">{kpi.label}</span>
              </div>
              <div className="flex h-10 items-center justify-center rounded-lg border border-subtle/80 bg-surface px-2 sm:h-12">
                <CountUp value={kpi.value} format={kpi.format} run={os.initKey} className={cn("whitespace-nowrap font-mono text-sm font-semibold leading-none tracking-tight tabular-nums sm:text-base lg:text-lg", kpi.cls)} />
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-3 rounded-xl border border-subtle bg-canvas p-3.5 sm:p-4">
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
              <div className="grid w-full grid-cols-4 rounded-lg border border-subtle bg-surface p-0.5 font-mono text-[11px] sm:inline-flex sm:w-auto">
                {(["1M", "3M", "YTD", "1Y"] as IbPerfRange[]).map((r) => (
                  <button key={r} type="button" className={cn("cursor-pointer rounded-md px-2.5 py-1 text-center", os.ibPerfRange === r ? "bg-elevated font-semibold text-accent-green" : "text-[#64748b] hover:text-white")} onClick={() => os.setIbPerfRange(r)}>{r}</button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-[#94a3b8] sm:text-[11px]">
                <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-2.5 bg-accent-green" />Profit (&gt;0%)</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-2.5 bg-accent-red" />Drawdown (&lt;0%)</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 border-t border-dashed border-[#94a3b8]" />0% Base</span>
              </div>
            </div>
          </div>
          <div className="relative h-[215px] w-full select-none sm:h-[230px]">
            <svg className="h-full w-full overflow-visible" viewBox={`0 0 ${chart.w} ${chart.h}`}>
              <line x1="42" x2={chart.w - 14} y1={chart.zeroY} y2={chart.zeroY} stroke="#94a3b8" strokeDasharray="4 4" opacity="0.4" />
              <path d={`${chart.curve} L ${chart.pts[chart.pts.length - 1]?.x ?? 0} ${chart.zeroY} L ${chart.pts[0]?.x ?? 0} ${chart.zeroY} Z`} fill="rgba(104,211,145,0.12)" />
              <path d={chart.curve} fill="none" stroke="#68d391" strokeWidth="2.2" className="svg-draw-line" />
              {chart.pts.map((p, i) => (
                <circle key={p.d.date} cx={p.x} cy={p.y} r="8" fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
              ))}
            </svg>
            {hovered ? (
              <div className="pointer-events-none absolute top-2 left-12 z-30 min-w-[195px] rounded-xl border border-strong bg-chrome/95 p-3 text-xs shadow-2xl">
                <div className="mb-2 border-b border-subtle pb-1.5 font-mono text-[11px] text-[#94a3b8]">{hovered.d.date}</div>
                <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
                  <div className="flex justify-between gap-4"><span>Return %</span><span className={hovered.d.ret >= 0 ? "text-accent-green" : "text-accent-red"}>{hovered.d.ret >= 0 ? "+" : ""}{hovered.d.ret.toFixed(2)}%</span></div>
                  <div className="flex justify-between gap-4"><span className="text-[#94a3b8]">Period PnL</span><span className={hovered.d.pnl >= 0 ? "text-accent-green" : "text-accent-red"}>{formatSignedHkdInt(hovered.d.pnl)}</span></div>
                  <div className="flex justify-between gap-4 border-t border-subtle pt-1"><span className="text-[#94a3b8]">Net Liq Value</span><span className="text-white">{formatHkdInt(hovered.d.nlv)}</span></div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section className="init-reveal saas-card space-y-4 p-4 sm:p-5" style={{ animationDelay: "0.14s" }}>
        <div className="flex flex-col justify-between gap-3 border-b border-subtle pb-3.5 lg:flex-row lg:items-center">
          <h2 className="text-base font-semibold text-white">My Positions</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-subtle bg-canvas p-0.5 font-mono text-[11px]">
              {(["All", "US", "HK", "ETF"] as IbMarket[]).map((m) => (
                <button key={m} type="button" className={cn("cursor-pointer rounded-md px-2 py-1", os.ibPosMarket === m ? "bg-elevated text-white" : "text-[#64748b]")} onClick={() => os.setIbPosMarket(m)}>{m}</button>
              ))}
            </div>
            <input value={os.ibPosSearch} onChange={(e) => os.setIbPosSearch(e.target.value)} placeholder="Search symbol" className="rounded-lg border border-subtle bg-canvas px-3 py-1.5 text-xs text-white focus:border-strong focus:outline-none" />
          </div>
        </div>
        <div className="space-y-2 md:hidden">
          {positions.map((p) => (
            <div key={p.symbol} className="rounded-xl border border-subtle bg-canvas p-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-mono text-sm font-semibold text-white">{p.symbol}</div>
                  <div className="text-[11px] text-[#64748b]">{p.name}</div>
                </div>
                <span className={cn("font-mono text-xs", p.unrealizedPnlHKD >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(p.unrealizedPnlHKD)}</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px] text-[#94a3b8]">
                <span>Qty {p.qty}</span>
                <span className="text-right">{formatHkdInt(p.marketValueHKD)}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-subtle text-[11px] tracking-wider text-[#64748b] uppercase">
                <th className="py-2 pl-3">Symbol</th><th className="px-3">Name</th><th className="px-3">Mkt</th><th className="px-3 text-right">Qty</th><th className="px-3 text-right">Last</th><th className="px-3 text-right">Mkt Value</th><th className="px-3 text-right">Daily PnL</th><th className="px-3 text-right">Unrlzd</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle/60">
              {positions.map((p) => (
                <tr key={p.symbol}>
                  <td className="py-2.5 pl-3 font-mono font-semibold text-white">{p.symbol}</td>
                  <td className="px-3 text-[#94a3b8]">{p.name}</td>
                  <td className="px-3">{p.market}</td>
                  <td className="px-3 text-right font-mono">{p.qty}</td>
                  <td className="px-3 text-right font-mono">{p.lastPrice.toFixed(2)}</td>
                  <td className="px-3 text-right font-mono">{formatHkdInt(p.marketValueHKD)}</td>
                  <td className={cn("px-3 text-right font-mono", p.dailyPnlHKD >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(p.dailyPnlHKD)}</td>
                  <td className={cn("px-3 text-right font-mono", p.unrealizedPnlHKD >= 0 ? "text-accent-green" : "text-accent-red")}>{formatSignedHkdInt(p.unrealizedPnlHKD)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="init-reveal saas-card space-y-4 p-4 sm:p-5" style={{ animationDelay: "0.22s" }}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
          <h2 className="text-sm font-semibold text-white">Trading Calendar</h2>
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
              <button key={iso} type="button" className={cn("min-h-[40px] rounded-lg border px-1 py-1 text-left", os.ibCalSelectedDay === day ? "border-accent-green bg-elevated" : "border-subtle bg-canvas", pnl > 0 && "text-accent-green", pnl < 0 && "text-accent-red")} onClick={() => os.setIbCalSelectedDay(day)}>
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
        <div className="flex items-center justify-between gap-3 rounded-xl border border-strong bg-elevated/55 px-4 py-3 font-mono">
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
