import { useNavigate } from "react-router"
import { CAT_MONTHLY_HISTORY } from "@/os/dummy.ts"
import { formatHkdInt } from "@/os/format.ts"
import { CategoryIcon } from "@/os/BrandMark.tsx"
import { categoryMeta, donutSlicePath, monthCategorySpend, treemapLayout } from "@/os/logic.ts"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"
import type { ExpenseCategory } from "@/os/types.ts"

function buildDonutSlices(ordered: ExpenseCategory[], values: number[], total: number) {
  return ordered.map((cat, i) => {
    const value = values[i] ?? 0
    const start = values.slice(0, i).reduce((sum, v) => sum + (v / total) * 360, 0)
    const sweep = (value / total) * 360
    return { cat, value, start, end: start + sweep, pct: (value / total) * 100 }
  })
}

export function CategoryBreakdown() {
  const navigate = useNavigate()
  const os = useOs()
  const cats = monthCategorySpend(os.expenseCategories, os.catMonthIndex)
  const hidden = new Set(os.pieHiddenIds)
  const visible = cats.filter((c) => !hidden.has(c.id) && (os.pieView === "assets" || c.spent > 0 || true))
  const sorted = [...visible].sort((a, b) => (os.pieView === "assets" ? b.monthlyAvg - a.monthlyAvg : b.spent - a.spent))
  const ordered = os.pieDirection === "ccw" ? [...sorted].reverse() : sorted
  const values = ordered.map((c) => (os.pieView === "assets" ? c.monthlyAvg : c.spent))
  const total = values.reduce((s, v) => s + v, 0) || 1
  const avgTotal = cats.reduce((s, c) => s + c.monthlyAvg, 0)
  const month = CAT_MONTHLY_HISTORY[os.catMonthIndex]

  const slices = buildDonutSlices(ordered, values, total)

  const tree = treemapLayout(
    ordered.map((c, i) => ({ id: c.id, value: values[i] || 1 })),
    100,
    100
  )

  function onCatClick(id: string, name: string) {
    if (os.pieSelectedId === id) {
      os.drillToCategory(name)
      navigate("/transactions")
      return
    }
    os.setPieSelectedId(id)
  }

  return (
    <section className="init-reveal saas-card p-3.5 sm:p-5" style={{ animationDelay: "0.42s" }}>
      <div className="flex flex-col justify-between gap-3 border-b border-subtle pb-3.5 sm:pb-4 lg:flex-row lg:items-center">
        <h2 className="text-sm font-semibold text-white">Category Breakdown & Expense Thresholds</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-subtle bg-canvas p-0.5 text-[11px] font-medium">
            <button type="button" className={cn("cursor-pointer rounded-md px-2.5 py-1", os.pieView === "expense" ? "bg-elevated text-white" : "text-[#64748b] hover:text-white")} onClick={() => os.setPieView("expense")}>By Spending</button>
            <button type="button" className={cn("cursor-pointer rounded-md px-2.5 py-1", os.pieView === "assets" ? "bg-elevated text-white" : "text-[#64748b] hover:text-white")} onClick={() => os.setPieView("assets")}>By Assets</button>
          </div>
          <div className="inline-flex rounded-lg border border-subtle bg-canvas p-0.5 font-mono text-[11px]">
            <button type="button" className={cn("cursor-pointer rounded-md px-2 py-1", os.pieShape === "donut" ? "bg-elevated font-semibold text-accent-orange" : "text-[#64748b] hover:text-white")} onClick={() => os.setPieShape("donut")}>Donut</button>
            <button type="button" className={cn("cursor-pointer rounded-md px-2 py-1", os.pieShape === "treemap" ? "bg-elevated font-semibold text-accent-orange" : "text-[#64748b] hover:text-white")} onClick={() => os.setPieShape("treemap")}>Treemap</button>
          </div>
          <div className="inline-flex rounded-lg border border-subtle bg-canvas p-0.5 font-mono text-[11px]">
            <button type="button" title="Sort slices descending clockwise" className={cn("cursor-pointer rounded-md px-2 py-1", os.pieDirection === "cw" ? "bg-elevated font-semibold text-accent-orange" : "text-[#64748b] hover:text-white")} onClick={() => os.setPieDirection("cw")}>↻ CW</button>
            <button type="button" title="Sort slices descending anticlockwise" className={cn("cursor-pointer rounded-md px-2 py-1", os.pieDirection === "ccw" ? "bg-elevated font-semibold text-accent-orange" : "text-[#64748b] hover:text-white")} onClick={() => os.setPieDirection("ccw")}>↺ CCW</button>
          </div>
          {os.pieView === "expense" ? (
            <div className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-canvas p-0.5 font-mono text-[11px]">
              <button type="button" aria-label="Previous Month" className="cursor-pointer rounded-md px-2 py-1 text-[#94a3b8] hover:bg-elevated hover:text-white" onClick={() => os.setCatMonthIndex(Math.max(0, os.catMonthIndex - 1))}>‹</button>
              <span className="min-w-[74px] px-2 py-1 text-center font-semibold text-white tabular-nums">{month?.label ?? "Nov 2026"}</span>
              <button type="button" aria-label="Next Month" className="cursor-pointer rounded-md px-2 py-1 text-[#94a3b8] hover:bg-elevated hover:text-white" onClick={() => os.setCatMonthIndex(Math.min(CAT_MONTHLY_HISTORY.length - 1, os.catMonthIndex + 1))}>›</button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-1 items-start gap-3.5 sm:mt-4 sm:gap-5 lg:grid-cols-12">
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-subtle/70 bg-canvas/60 p-2.5 sm:p-3 lg:col-span-4">
          <div className="relative flex w-full items-center justify-center py-0 select-none">
            {os.pieShape === "donut" ? (
              <svg className="donut-reveal h-[276px] w-[276px] max-w-full overflow-visible sm:h-[296px] sm:w-[296px]" viewBox="0 0 220 220">
                {slices.map((slice) => {
                  const color = categoryMeta(slice.cat.name).color
                  const hot = os.pieHoveredId === slice.cat.id || os.pieSelectedId === slice.cat.id
                  return (
                    <path
                      key={slice.cat.id}
                      className={cn("pie-slice", hot && "is-hot")}
                      d={donutSlicePath(110, 110, 96, 58, slice.start, Math.max(slice.start + 0.4, slice.end))}
                      fill={color}
                      opacity={os.pieHoveredId && os.pieHoveredId !== slice.cat.id ? 0.35 : 0.95}
                      onMouseEnter={() => os.setPieHoveredId(slice.cat.id)}
                      onMouseLeave={() => os.setPieHoveredId(null)}
                      onClick={() => onCatClick(slice.cat.id, slice.cat.name)}
                    />
                  )
                })}
              </svg>
            ) : (
              <div className="relative h-[360px] w-full overflow-hidden rounded-lg bg-canvas sm:h-[390px]">
                {tree.map((box) => {
                  const cat = ordered.find((c) => c.id === box.id)
                  if (!cat) return null
                  const color = categoryMeta(cat.name).color
                  return (
                    <button
                      key={box.id}
                      type="button"
                      className="absolute overflow-hidden border border-canvas text-left"
                      style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%`, background: color }}
                      onClick={() => onCatClick(cat.id, cat.name)}
                    >
                      <span className="block p-1.5 text-[10px] font-semibold text-[#13151a]">{cat.name}</span>
                    </button>
                  )
                })}
              </div>
            )}
            {os.pieShape === "donut" ? (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                <span className="text-[10px] font-semibold tracking-wider text-[#64748b] uppercase">{os.pieView === "expense" ? "NOV26 EXPENSE" : "ASSETS MIX"}</span>
                <span className="mt-0.5 font-mono text-xl font-semibold text-white tabular-nums">{formatHkdInt(total)}</span>
              </div>
            ) : null}
          </div>
          <div className="w-full space-y-2.5 border-t border-subtle/80 pt-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748b]">Total vs Monthly Avg</span>
              <strong className="font-mono text-white tabular-nums">{formatHkdInt(total)} / {formatHkdInt(avgTotal)} ({Math.round((total / avgTotal) * 100)}%)</strong>
            </div>
            <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[#64748b]">
              <span className="flex items-center gap-1 text-accent-green"><span className="h-1.5 w-1.5 rounded-full bg-accent-green" />&lt;80% OK</span>
              <span className="flex items-center gap-1 text-accent-amber"><span className="h-1.5 w-1.5 rounded-full bg-accent-amber" />80–100% Warn</span>
              <span className="flex items-center gap-1 text-accent-red"><span className="h-1.5 w-1.5 rounded-full bg-accent-red" />&gt;100% Crit</span>
            </div>
          </div>
        </div>
        <div className="lg:col-span-8">
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {sorted.map((cat) => {
              const ratio = cat.monthlyAvg > 0 ? cat.spent / cat.monthlyAvg : 0
              const pct = Math.min(140, ratio * 100)
              const tone = ratio > 1 ? "crit" : ratio >= 0.8 ? "warn" : "ok"
              const meta = categoryMeta(cat.name)
              const hot = os.pieHoveredId === cat.id || os.pieSelectedId === cat.id
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={cn("pie-leg-row flex cursor-pointer items-center gap-2.5 rounded-xl border border-subtle bg-canvas/40 p-2.5 text-left", hot && "is-selected")}
                  style={{ ["--cat-color" as string]: meta.color }}
                  onMouseEnter={() => os.setPieHoveredId(cat.id)}
                  onMouseLeave={() => os.setPieHoveredId(null)}
                  onClick={() => onCatClick(cat.id, cat.name)}
                >
                  <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", meta.badge)}>
                    <CategoryIcon name={cat.name} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-white">{cat.name}</span>
                      <span className="font-mono text-[11px] text-white tabular-nums">{formatHkdInt(cat.spent)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-chrome">
                      <div className={cn("h-full rounded-full", tone === "ok" && "threshold-bar-ok", tone === "warn" && "threshold-bar-warn", tone === "crit" && "threshold-bar-crit")} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#64748b]">{Math.round(ratio * 100)}% of avg {formatHkdInt(cat.monthlyAvg)}</div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3 text-xs">
        <span className="text-[#64748b]">
          {os.layoutLocked
            ? <>Click once to select · Click again to view transactions · <span className="text-accent-amber">Layout locked</span></>
            : "Click once to select · Click again to view transactions · Drag cards to reorder"}
        </span>
      </div>
    </section>
  )
}
