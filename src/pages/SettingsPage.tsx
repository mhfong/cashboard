import { useNavigate } from "react-router"
import { PageTitle } from "@/components/ledger/PageTitle.tsx"
import { BrandMark } from "@/os/BrandMark.tsx"
import { formatHkdInt } from "@/os/format.ts"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

function Switch({ on, onClick, label, onClass = "bg-accent-green" }: { on: boolean; onClick: () => void; label: string; onClass?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={cn("relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors", on ? onClass : "bg-elevated")} onClick={onClick}>
      <span className={cn("pointer-events-none inline-block h-4 w-4 transform rounded-full bg-chrome transition", on ? "translate-x-4" : "translate-x-0")} />
    </button>
  )
}

export function SettingsPage() {
  const os = useOs()
  const navigate = useNavigate()
  const armed = os.guardrails.filter((g) => g.enabled).length

  return (
    <main className="mx-auto w-full max-w-[1140px] flex-1 space-y-5 p-3.5 pb-24 sm:p-6 lg:pb-6">
      <PageTitle />
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          os.toast("Preferences saved", "Preview session only — nothing is stored", "badge-green")
        }}
      >
        <section className="init-reveal saas-card space-y-4 p-4 sm:p-5" style={{ animationDelay: "0.05s" }}>
          <div className="border-b border-subtle pb-3">
            <h2 className="text-base font-semibold text-white">Profile & Currency</h2>
            <p className="mt-0.5 text-xs text-[#64748b]">Editing your display name immediately updates initials on both gradient-ring avatars</p>
          </div>
          <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
            <div>
              <label htmlFor="settings-display-name" className="mb-1.5 block font-medium text-[#94a3b8]">Display Name</label>
              <input id="settings-display-name" value={os.displayName} onChange={(e) => os.setDisplayName(e.target.value)} className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2 text-white focus:border-strong focus:outline-none" />
            </div>
            <div>
              <label htmlFor="settings-currency" className="mb-1.5 block font-medium text-[#94a3b8]">Base Currency <span className="font-normal text-[#64748b]">(read-only)</span></label>
              <input id="settings-currency" value="HKD (HK$)" readOnly className="w-full cursor-not-allowed rounded-lg border border-subtle bg-chrome px-3.5 py-2 font-mono text-[#94a3b8] focus:outline-none" />
            </div>
          </div>
        </section>

        <section className="init-reveal saas-card space-y-4 p-4 sm:p-5" style={{ animationDelay: "0.11s" }}>
          <div className="flex items-center justify-between gap-2 border-b border-subtle pb-3">
            <div>
              <h2 className="text-base font-semibold text-white">Guardrails Thresholds</h2>
              <p className="mt-0.5 text-xs text-[#64748b]">Numeric limits referenced across guardrails & Health</p>
            </div>
            <span className="shrink-0 rounded badge-green px-2 py-0.5 font-mono text-[10px]">Live Sync</span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs sm:gap-4 lg:grid-cols-4">
            <div>
              <label htmlFor="thresh-min-cash" className="mb-1.5 block truncate text-[11px] font-medium text-[#94a3b8] sm:text-xs">Min Cash (HK$)</label>
              <input id="thresh-min-cash" type="number" step="500" min="0" value={os.thresholds.minCash} onChange={(e) => os.setThresholds({ ...os.thresholds, minCash: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white tabular-nums focus:border-strong focus:outline-none" />
            </div>
            <div>
              <label htmlFor="thresh-max-expense" className="mb-1.5 block truncate text-[11px] font-medium text-[#94a3b8] sm:text-xs">Max Expense (HK$)</label>
              <input id="thresh-max-expense" type="number" step="500" min="0" value={os.thresholds.maxExpense} onChange={(e) => os.setThresholds({ ...os.thresholds, maxExpense: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white tabular-nums focus:border-strong focus:outline-none" />
            </div>
            <div>
              <label htmlFor="thresh-max-util" className="mb-1.5 block truncate text-[11px] font-medium text-[#94a3b8] sm:text-xs">Card Util Cap (%)</label>
              <input id="thresh-max-util" type="number" min="5" max="100" value={os.thresholds.maxUtil} onChange={(e) => os.setThresholds({ ...os.thresholds, maxUtil: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white tabular-nums focus:border-strong focus:outline-none" />
            </div>
            <div>
              <label htmlFor="thresh-min-savings" className="mb-1.5 block truncate text-[11px] font-medium text-[#94a3b8] sm:text-xs">Min Savings (%)</label>
              <input id="thresh-min-savings" type="number" min="5" max="90" value={os.thresholds.minSavings} onChange={(e) => os.setThresholds({ ...os.thresholds, minSavings: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-white tabular-nums focus:border-strong focus:outline-none" />
            </div>
          </div>
        </section>

        <section className="init-reveal saas-card space-y-3 p-4 sm:p-5" style={{ animationDelay: "0.17s" }}>
          <div className="flex items-center justify-between gap-2 border-b border-subtle pb-3.5">
            <div>
              <h2 className="text-base font-semibold text-white">Cash & Credit Guardrails</h2>
              <p className="mt-0.5 text-xs text-[#64748b]">Toggle cash buffer, spending, utilization & savings policies</p>
            </div>
            <span className="shrink-0 rounded badge-purple px-2 py-0.5 font-mono text-[10px]">Policy Switches</span>
          </div>
          <div className="divide-y divide-subtle/70">
            {os.guardrails.map((g) => {
              const valStr = g.key === "minCash" || g.key === "maxExpense" ? formatHkdInt(os.thresholds[g.key]) : `${os.thresholds[g.key]}%`
              return (
                <div key={g.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-medium text-white">{g.title}</span>
                      <span className={cn("shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px]", g.badge)}>{valStr}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#64748b]">{g.descPrefix} {valStr}</div>
                  </div>
                  <Switch
                    on={g.enabled}
                    label={g.title}
                    onClass={g.color}
                    onClick={() => {
                      os.setGuardrails((prev) => prev.map((item) => item.id === g.id ? { ...item, enabled: !item.enabled } : item))
                      os.setHealthSimOverride(null)
                    }}
                  />
                </div>
              )
            })}
          </div>
          <div className="flex items-center justify-between border-t border-subtle pt-3 text-[11px] text-[#64748b]">
            <span>Checkpoint: <strong className="font-mono text-white">dueDate − 2d</strong></span>
            <span className="font-mono text-accent-green">{armed}/4 Armed</span>
          </div>
        </section>

        <section className="init-reveal grid grid-cols-1 gap-4 lg:grid-cols-2" style={{ animationDelay: "0.23s" }}>
          <div className="saas-card space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <h3 className="text-sm font-semibold text-white">Preview Notifications</h3>
              <span className="rounded badge-cyan px-2 py-0.5 font-mono text-[10px]">Preview Only</span>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <div className="text-xs font-medium text-white">Email summaries</div>
                <div className="text-[11px] leading-snug text-[#64748b]">Weekly HKD cash flow digest (preview only)</div>
              </div>
              <Switch on={os.notifyEmail} label="Email summaries" onClick={() => os.setNotifyEmail((v) => !v)} />
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-subtle/60 py-2">
              <div className="min-w-0">
                <div className="text-xs font-medium text-white">Statement ready</div>
                <div className="text-[11px] leading-snug text-[#64748b]">Alert when a statement or Borrow Date opens</div>
              </div>
              <Switch on={os.notifyStatement} label="Statement ready" onClick={() => os.setNotifyStatement((v) => !v)} />
            </div>
          </div>
          <div className="saas-card flex flex-col justify-between p-4 sm:p-5">
            <div>
              <div className="flex items-center justify-between border-b border-subtle pb-3">
                <h3 className="text-sm font-semibold text-white">Theme & Brand Preview</h3>
                <span className="rounded badge-purple px-2 py-0.5 font-mono text-[10px]">Active</span>
              </div>
              <div className="mt-3.5 flex items-center gap-3 rounded-xl border border-subtle bg-canvas p-3">
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-[9px]"><BrandMark /></div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">CashBoard · Obsidian Pastel Dark</div>
                  <div className="truncate font-mono text-[11px] text-[#64748b]">cashboard_personal_financial_os.html</div>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[#94a3b8]">
                CashBoard is styled in the <strong className="text-white">Obsidian Pastel Dark</strong> system (<code className="font-mono text-accent-orange">#16181d</code> canvas, <code className="font-mono text-accent-cyan">#1b1e26</code> elevated surfaces, and 8 pastel semantic accents) for legible tabular HK$ telemetry.
              </p>
            </div>
            <div className="mt-4 flex items-center gap-1.5">
              {["bg-accent-red","bg-accent-orange","bg-accent-amber","bg-accent-green","bg-accent-cyan","bg-accent-blue","bg-accent-purple","bg-accent-pink"].map((c) => (
                <span key={c} className={cn("h-3 w-3 rounded-full", c)} />
              ))}
            </div>
          </div>
        </section>

        <div className="init-reveal flex flex-col justify-between gap-3 pt-1 sm:flex-row sm:items-center" style={{ animationDelay: "0.28s" }}>
          <span className="font-mono text-xs text-[#64748b]">Session-only preview persistence</span>
          <div className="flex w-full items-center gap-2.5 sm:w-auto">
            <button type="button" className="flex-1 cursor-pointer rounded-lg border border-subtle bg-surface px-3.5 py-2.5 font-mono text-xs text-accent-red transition-colors hover:border-strong hover:bg-elevated sm:flex-none" onClick={() => navigate("/login")}>Log out</button>
            <button type="submit" className="flex-1 cursor-pointer rounded-lg bg-accent-orange px-4 py-2.5 text-xs font-semibold text-[#13151a] transition-colors hover:bg-[#eda772] sm:flex-none">Save preferences</button>
          </div>
        </div>
      </form>
    </main>
  )
}
