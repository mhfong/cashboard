import { type FormEvent, useState } from "react"
import { useNavigate } from "react-router"
import { Check, Moon, Sparkles } from "lucide-react"
import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { CycleToggle } from "@/components/os/CycleToggle.tsx"
import { AURA_THEMES, COLOR_MODES, useAppearance, type VisualFxMode } from "@/os/appearance.ts"
import { GradientAvatar, SovereignCrest } from "@/os/BrandMark.tsx"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

export function SettingsPage() {
  const os = useOs()
  const navigate = useNavigate()
  const { mode, aura, fx, setColorMode, setAuraTheme, setVisualFxMode } = useAppearance()
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")

  function onSavePreferences(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    void os.savePreferences()
  }

  function onChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (os.supabaseEnabled) {
      void os.updateAccountPassword(currentPassword, newPassword, confirmPassword).then((ok) => {
        if (ok) {
          setCurrentPassword("")
          setNewPassword("")
          setConfirmPassword("")
        }
      })
      return
    }
    if (os.changePassword(currentPassword, newPassword, confirmPassword)) {
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
    }
  }

  return (
    <main className="mx-auto w-full max-w-[1140px] flex-1 space-y-5 p-3.5 pb-24 sm:p-6 lg:pb-6">
      <PageTitle />
      <form className="init-reveal" style={{ animationDelay: "0.05s" }} onSubmit={onSavePreferences}>
        <section className="saas-card card-tone-orange space-y-4 p-4 sm:p-5">
          <div className="border-b border-subtle pb-3">
            <h2 className="text-base font-semibold text-ink">Profile</h2>
            <p className="mt-0.5 text-xs text-ink-muted">Editing your display name immediately updates initials on both gradient-ring avatars</p>
          </div>
          <div
            className="premium-well flex flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle/90 p-3.5 sm:p-4"
            style={{ ["--well-glow" as string]: "rgba(229, 153, 96, 0.14)" }}
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <GradientAvatar initials={os.initials} sizeClass="h-12 w-12" textClass="text-sm" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge-orange rounded px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase">
                    Personal Finance OS
                  </span>
                  <span className={`font-mono text-[10px] font-medium ${os.supabaseEnabled ? "text-accent-green" : "text-accent-cyan"}`}>
                    {os.supabaseEnabled ? "● Live Cloud Ledger" : "● Local Preview"}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-ink-secondary">
                  Avatar initials sync across header &amp; sidebar
                </div>
              </div>
            </div>
            <div className="rounded-lg border border-subtle bg-canvas/80 px-2.5 py-1 font-mono text-[10px] tracking-wider text-ink-muted uppercase">
              Initials · <strong className="text-ink">{os.initials}</strong>
            </div>
          </div>
          <div className="max-w-md space-y-3 text-xs">
            <div>
              <label htmlFor="settings-display-name" className="mb-1.5 block font-medium text-ink-secondary">Display Name</label>
              <input id="settings-display-name" value={os.displayName} onChange={(e) => os.setDisplayName(e.target.value)} className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2 text-ink focus:border-strong focus:outline-none" />
            </div>
            <div className="flex flex-col justify-between gap-2.5 pt-1 sm:flex-row sm:items-center">
              <span className="font-mono text-[11px] text-ink-muted">
                {os.supabaseEnabled ? "Ledger changes save to your account" : "Session-only preview persistence"}
              </span>
              <button
                type="submit"
                className="btn-premium-cta w-full shrink-0 cursor-pointer rounded-lg px-4 py-2.5 text-xs font-semibold sm:w-auto"
              >
                Save preferences
              </button>
            </div>
          </div>
        </section>
      </form>

      <section
        aria-label="Appearance and Visual FX"
        className="init-reveal saas-card card-tone-cyan space-y-4 p-4 sm:p-5"
        style={{ animationDelay: "0.065s" }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-subtle pb-3 sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent-orange" />
              <h2 className="text-base font-semibold text-ink">Appearance &amp; Visual FX</h2>
            </div>
            <p className="mt-0.5 text-xs text-ink-muted">
              Switch between Platinum Gold light &amp; Slate Obsidian dark, plus conic accent auras
            </p>
          </div>
          <CycleToggle
            value={fx}
            options={[
              { value: "dynamic", label: "Dynamic FX", toneClass: "font-semibold text-accent-orange" },
              { value: "calm", label: "Calm Static", toneClass: "font-semibold text-accent-cyan" },
            ]}
            ariaLabel="Visual FX mode"
            className="font-mono"
            onChange={(next: VisualFxMode) => setVisualFxMode(next)}
          />
        </div>

        <div className="space-y-2">
          <div className="font-mono text-[10px] font-semibold tracking-wider text-ink-subtle uppercase">
            Surface Theme
          </div>
          <div role="radiogroup" aria-label="Color Mode" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {COLOR_MODES.map((item) => {
              const active = mode === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setColorMode(item.id)
                    os.toast("Surface Theme Applied", `${item.label} · ${item.subtitle}`, "badge-gold")
                  }}
                  className={cn(
                    "premium-well flex cursor-pointer flex-col justify-between gap-3 rounded-xl border p-3.5 text-left transition-all",
                    active
                      ? "border-accent-orange/70 ring-1 ring-accent-orange/40 shadow-[0_8px_24px_-8px_rgba(181,138,48,0.32)]"
                      : "border-subtle hover:border-strong"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={cn("inline-flex h-6 w-6 items-center justify-center rounded-md", item.id === "light" ? "badge-gold" : "badge-slate")}>
                        {item.id === "light" ? <SovereignCrest className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {item.swatches.map((hex) => (
                          <span
                            key={hex}
                            className="h-3 w-3 rounded-full ring-1 ring-ink/20"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    {active ? (
                      <span className="badge-orange inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase">
                        <Check className="h-2.5 w-2.5" />
                        Active
                      </span>
                    ) : null}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-ink">{item.label}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-ink-muted">{item.subtitle}</div>
                  </div>
                  <div
                    className="h-2 w-full rounded-full border border-subtle/60"
                    style={{ backgroundImage: item.barGradient }}
                  />
                </button>
              )
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="font-mono text-[10px] font-semibold tracking-wider text-ink-subtle uppercase">
            Accent Aura Ring
          </div>
          <div role="radiogroup" aria-label="Aura Color Theme" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {AURA_THEMES.map((theme) => {
              const active = aura === theme.id
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setAuraTheme(theme.id)
                    os.toast("Aura Theme Applied", `${theme.label} · ${theme.subtitle}`, "badge-purple")
                  }}
                  className={cn(
                    "premium-well flex cursor-pointer flex-col justify-between gap-3 rounded-xl border p-3.5 text-left transition-all",
                    active
                      ? "border-accent-orange/70 ring-1 ring-accent-orange/40 shadow-[0_8px_24px_-8px_rgba(229,153,96,0.35)]"
                      : "border-subtle hover:border-strong"
                  )}
                  style={{ ["--well-glow" as string]: `${theme.swatches[0]}22` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {theme.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="h-3 w-3 rounded-full ring-1 ring-ink/20"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    {active ? (
                      <span className="badge-orange inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase">
                        <Check className="h-2.5 w-2.5" />
                        Active
                      </span>
                    ) : null}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-ink">{theme.label}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-ink-muted">{theme.subtitle}</div>
                  </div>
                  <div
                    className="h-1.5 w-full rounded-full"
                    style={{
                      backgroundImage: `linear-gradient(90deg, ${theme.swatches[0]} 0%, ${theme.swatches[1]} 52%, ${theme.swatches[2]} 100%)`,
                    }}
                  />
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-subtle/80 bg-canvas/70 px-3 py-2 font-mono text-[11px] text-ink-secondary">
          <span>Tip: Toggle Platinum Light / Slate Dark anytime from the header bar</span>
          <span className="text-[10px] text-ink-subtle">Saved locally on this device</span>
        </div>
      </section>

      <form className="init-reveal" style={{ animationDelay: "0.08s" }} onSubmit={onChangePassword}>
        <section className="saas-card card-tone-purple space-y-4 p-4 sm:p-5">
          <div className="border-b border-subtle pb-3">
            <h2 className="text-base font-semibold text-ink">Password</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {os.supabaseEnabled
                ? "Enter your current password, then choose a new one."
                : os.hasSessionPassword
                  ? "Enter the current preview password, then choose a new one. Nothing is stored or sent."
                  : "No password is set yet — leave current password blank to create one. Preview session only."}
            </p>
          </div>
          <div className="grid max-w-md gap-3 text-xs">
            <div>
              <label htmlFor="settings-current-password" className="mb-1.5 block font-medium text-ink-secondary">Current password</label>
              <input
                id="settings-current-password"
                type="password"
                autoComplete="off"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2 text-ink focus:border-strong focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="settings-new-password" className="mb-1.5 block font-medium text-ink-secondary">New password</label>
              <input
                id="settings-new-password"
                type="password"
                autoComplete="off"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2 text-ink focus:border-strong focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="settings-confirm-password" className="mb-1.5 block font-medium text-ink-secondary">Confirm new password</label>
              <input
                id="settings-confirm-password"
                type="password"
                autoComplete="off"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2 text-ink focus:border-strong focus:outline-none"
              />
            </div>
            <div className="flex justify-end pt-1">
              <button type="submit" className="btn-premium-cta w-full cursor-pointer rounded-lg px-4 py-2.5 text-xs font-semibold sm:w-auto">
                Update password
              </button>
            </div>
          </div>
        </section>
      </form>

      <section className="init-reveal saas-card card-tone-red flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5" style={{ animationDelay: "0.11s" }}>
        <div>
          <h2 className="text-sm font-semibold text-ink">Session</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            {os.supabaseEnabled ? "Sign out of your account on this device" : "Return to the login screen for this preview session"}
          </p>
        </div>
        <button
          type="button"
          className="w-full cursor-pointer rounded-lg border border-accent-red/35 bg-accent-red/10 px-4 py-2 font-mono text-xs font-semibold text-accent-red transition-colors hover:border-accent-red/60 hover:bg-accent-red/15 sm:w-auto"
          onClick={() => {
            void os.signOut().then(() => navigate("/login"))
          }}
        >
          Log out
        </button>
      </section>
    </main>
  )
}
