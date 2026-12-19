import { type FormEvent, useState } from "react"
import { Navigate, useNavigate } from "react-router"
import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { BrandMark } from "@/os/BrandMark.tsx"
import { useOs } from "@/os/store.tsx"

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
  const isDev = !supabaseEnabled && loginMode === "dev"

  if (supabaseEnabled && !authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-4 text-sm text-[#94a3b8]">
        <PageTitle />
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-[10px] shadow-md">
            <BrandMark />
          </div>
          <span className="font-mono text-xs text-[#94a3b8]">Restoring session…</span>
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
    <div className="flex min-h-screen items-center justify-center bg-canvas p-4 sm:p-6">
      <PageTitle />
      <div className="saas-card init-reveal w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="h-[52px] w-[52px] shrink-0 overflow-hidden rounded-[13px] shadow-md">
              <BrandMark />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-semibold tracking-tight text-white">CashBoard</span>
                <span className="rounded bg-elevated border border-subtle px-1.5 py-0.5 font-mono text-[10px] text-[#94a3b8]">v0.0.1</span>
              </div>
              <p className="font-mono text-[11px] tracking-wider text-[#64748b] uppercase">Personal Financial Dashboard</p>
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
          <h1 className="text-xl font-semibold tracking-tight text-white">Welcome back</h1>
        </div>

        <form className="space-y-4" noValidate onSubmit={(event) => void onSubmit(event)}>
          <div>
            <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-[#94a3b8]">
              Email address {isDev ? <span className="font-normal text-[#64748b]">(optional in dev)</span> : null}
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2.5 text-xs text-white placeholder-[#64748b] transition-colors focus:border-strong focus:outline-none sm:text-sm"
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="password" className="block text-xs font-medium text-[#94a3b8]">
                Password {isDev ? <span className="font-normal text-[#64748b]">(optional in dev)</span> : null}
              </label>
              <span className="font-mono text-[10px] text-[#64748b]">{isDev ? "No validation" : "Required"}</span>
            </div>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2.5 text-xs text-white placeholder-[#64748b] transition-colors focus:border-strong focus:outline-none sm:text-sm"
            />
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-subtle bg-canvas p-3 text-[11px] text-[#94a3b8]">
            <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${supabaseEnabled ? "bg-accent-amber" : isDev ? "bg-accent-cyan" : "bg-accent-amber"}`} />
            <span>
              <strong className="font-medium text-white">
                {supabaseEnabled ? "Sign in:" : isDev ? "Dev Mode:" : "Prod Mode:"}
              </strong>{" "}
              {supabaseEnabled ? (
                "Use your CashBoard email and password. App pages stay closed until the session is valid."
              ) : isDev ? (
                <>
                  Credentials are never validated, stored, or transmitted. Click{" "}
                  <strong className="text-accent-orange">Enter CashBoard</strong> or press{" "}
                  <kbd className="rounded border border-subtle bg-elevated px-1 py-0.2 font-mono text-[#e2e8f0]">Enter</kbd> to launch.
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
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent-orange px-4 py-2.5 text-sm font-semibold text-[#13151a] shadow-sm transition-colors hover:bg-[#eda772] disabled:opacity-60"
          >
            <span>{busy ? "Signing in…" : "Enter CashBoard"}</span>
            <span aria-hidden="true">→</span>
          </button>
        </form>
        <div className="mt-6 flex items-center justify-end border-t border-subtle pt-4 font-mono text-[11px] text-[#64748b]">
          <span>HKT (UTC+8)</span>
        </div>
      </div>
    </div>
  )
}
