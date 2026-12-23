import { type FormEvent, useState } from "react"
import { Moon, Sun } from "lucide-react"
import { Navigate, useNavigate } from "react-router"
import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { AURA_THEMES, useAppearance } from "@/os/appearance.ts"
import { BrandMark, SovereignCrest } from "@/os/BrandMark.tsx"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

export function LoginPage() {
  const navigate = useNavigate()
  const {
    loginMode,
    setLoginMode,
    setDisplayName,
    toast,
    hasSessionPassword,
    passwordMatches,
    supabaseEnabled,
    authReady,
    session,
    signIn,
  } = useOs()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const { mode, aura, toggleColorMode, setAuraTheme } = useAppearance()
  const isDev = !supabaseEnabled && loginMode === "dev"

  if (supabaseEnabled && !authReady) {
    return (
      <div className="login-backdrop flex min-h-screen items-center justify-center p-4 text-sm text-ink-secondary">
        <PageTitle />
        <div className="flex items-center gap-3">
          <div className="brand-gradient-ring h-9 w-9 shrink-0 rounded-[11px]">
            <div className="h-full w-full overflow-hidden rounded-[9.5px]">
              <BrandMark />
            </div>
          </div>
          <span className="font-mono text-xs text-ink-secondary">Restoring session…</span>
        </div>
      </div>
    )
  }

  if (supabaseEnabled && authReady && session) {
    return <Navigate to="/dashboard" replace />
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (supabaseEnabled) {
      if (!email.trim() || !password.trim()) {
        toast("Sign-In Required", "Enter email and password", "badge-amber")
        return
      }
      setBusy(true)
      const result = await signIn(email.trim(), password)
      setBusy(false)
      if (!result.ok) {
        toast("Incorrect password", result.message, "badge-amber")
        return
      }
      navigate("/dashboard")
      return
    }
    if (!isDev && (!email.trim() || !password.trim())) {
      toast("Sign-In Required", "Enter email and password or switch to Dev mode", "badge-amber")
      return
    }
    if (!isDev && hasSessionPassword && !passwordMatches(password)) {
      toast("Incorrect password", "Use the password from Settings, or switch to Dev mode", "badge-amber")
      return
    }
    if (email.includes("@")) {
      const raw = email.split("@")[0]?.replace(/[._-]+/g, " ").trim()
      if (raw) {
        setDisplayName(raw.replace(/\b\w/g, (ch) => ch.toUpperCase()))
      }
    }
    navigate("/dashboard")
  }

  return (
    <div className="login-backdrop flex min-h-screen items-center justify-center p-4 sm:p-6">
      <div aria-hidden="true" className="arch-grid-bg pointer-events-none absolute inset-0" />
      <PageTitle />
      <div className="saas-card card-tone-orange login-hero-card init-reveal relative z-10 w-full max-w-md p-6 sm:p-8">
        {mode === "light" ? (
          <div aria-hidden="true" className="mb-5 flex items-center gap-3">
            <span className="sovereign-rule-line" />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-orange/30 bg-surface/90 px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]">
              <SovereignCrest className="h-3.5 w-3.5" />
              <span className="font-mono text-[9px] font-semibold tracking-[0.2em] text-accent-orange uppercase">Platinum OS</span>
            </span>
            <span className="sovereign-rule-line-rev" />
          </div>
        ) : null}
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="brand-gradient-ring h-[54px] w-[54px] shrink-0 rounded-[14px]">
              <div className="h-full w-full overflow-hidden rounded-[12.5px]">
                <BrandMark />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="brand-wordmark text-lg font-semibold tracking-tight">CashBoard</span>
                <span className="ice-ribbon-pill rounded border px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">v0.0.1</span>
              </div>
              <p className="font-mono text-[11px] tracking-wider text-ink-muted uppercase">Personal Financial Dashboard</p>
            </div>
          </div>
          {supabaseEnabled ? null : (
            <button
              type="button"
              title="Click to switch between Dev and Prod mode"
              className={`shrink-0 cursor-pointer rounded-full px-2.5 py-1 font-mono text-[10px] transition-opacity hover:opacity-90 ${isDev ? "badge-cyan" : "badge-amber"}`}
              onClick={() => setLoginMode(isDev ? "prod" : "dev")}
            >
              {isDev ? "Dev" : "Prod"}
            </button>
          )}
        </div>

        <div className="mb-6">
          <h1 className="text-xl font-semibold tracking-tight text-ink">Welcome back</h1>
        </div>

        <form className="space-y-4" noValidate onSubmit={(event) => void onSubmit(event)}>
          <div>
            <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-ink-secondary">
              Email address {isDev ? <span className="font-normal text-ink-subtle">(optional in dev)</span> : null}
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2.5 text-xs text-ink placeholder-ink-subtle placeholder:text-xs transition-colors focus:border-strong focus:outline-none sm:text-sm sm:placeholder:text-sm"
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="password" className="block text-xs font-medium text-ink-secondary">
                Password {isDev ? <span className="font-normal text-ink-subtle">(optional in dev)</span> : null}
              </label>
              <span className="font-mono text-[10px] text-ink-subtle">{isDev ? "No validation" : "Required"}</span>
            </div>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2.5 text-xs text-ink placeholder-ink-subtle placeholder:text-xs transition-colors focus:border-strong focus:outline-none sm:text-sm sm:placeholder:text-sm"
            />
          </div>
          <div className="premium-well flex items-start gap-2.5 rounded-xl border border-subtle p-3 text-[11px] text-ink-secondary">
            <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${supabaseEnabled ? "bg-accent-amber" : isDev ? "bg-accent-cyan" : "bg-accent-amber"}`} />
            <span>
              <strong className="font-medium text-ink">
                {supabaseEnabled ? "Sign in:" : isDev ? "Dev Mode:" : "Prod Mode:"}
              </strong>{" "}
              {supabaseEnabled ? (
                "Use your CashBoard email and password. App pages stay closed until the session is valid."
              ) : isDev ? (
                <>
                  Credentials are never validated, stored, or transmitted. Click{" "}
                  <strong className="text-accent-orange">Enter CashBoard</strong> or press{" "}
                  <kbd className="rounded border border-subtle bg-elevated px-1 py-0.2 font-mono text-ink-body">Enter</kbd> to launch.
                </>
              ) : (
                "Requires both email and password before launching the preview shell (still local-only)."
              )}
            </span>
          </div>
          <button
            type="submit"
            aria-label="Enter CashBoard"
            disabled={busy}
            className="btn-premium-cta flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
          >
            <span>{busy ? "Signing in…" : "Enter CashBoard"}</span>
            <span aria-hidden="true">→</span>
          </button>
        </form>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-4 font-mono text-[11px] text-ink-subtle">
          <div className="flex items-center gap-2" role="group" aria-label="Select Aura theme">
            <span className="text-[10px] tracking-wider text-ink-subtle uppercase">Aura</span>
            {AURA_THEMES.map((theme) => {
              const active = aura === theme.id
              return (
                <button
                  key={theme.id}
                  type="button"
                  title={`Theme: ${theme.label}`}
                  aria-label={`Aura: ${theme.label}`}
                  aria-pressed={active}
                  onClick={() => setAuraTheme(theme.id)}
                  className={cn(
                    "h-3.5 w-3.5 cursor-pointer rounded-full transition-transform",
                    active ? "scale-125 ring-2 ring-ink/85" : "opacity-65 hover:scale-110 hover:opacity-100"
                  )}
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${theme.swatches[0]} 0%, ${theme.swatches[1]} 55%, ${theme.swatches[2]} 100%)`,
                  }}
                />
              )
            })}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleColorMode}
              aria-label={mode === "light" ? "Switch to Dark theme" : "Switch to Platinum Light theme"}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-subtle bg-canvas px-2.5 py-0.5 text-[10px] font-medium text-ink-secondary transition-colors hover:border-strong hover:text-ink"
            >
              {mode === "light" ? <Sun className="h-3 w-3 text-accent-orange" /> : <Moon className="h-3 w-3 text-accent-orange" />}
              <span>{mode === "light" ? "Platinum" : "Slate Dark"}</span>
            </button>
            <span>HKT (UTC+8)</span>
          </div>
        </div>
      </div>
    </div>
  )
}
