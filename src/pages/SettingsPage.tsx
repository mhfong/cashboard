import { type FormEvent, useState } from "react"
import { useNavigate } from "react-router"
import { PageTitle } from "@/components/layout/PageTitle.tsx"
import { useOs } from "@/os/store.tsx"

export function SettingsPage() {
  const os = useOs()
  const navigate = useNavigate()
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")

  function onSavePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    os.toast("Preferences saved", "Preview session only — nothing is stored", "badge-green")
  }

  function onChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (os.supabaseEnabled) {
      void os.updateAccountPassword(newPassword, confirmPassword).then((ok) => {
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
        <section className="saas-card space-y-4 p-4 sm:p-5">
          <div className="border-b border-subtle pb-3">
            <h2 className="text-base font-semibold text-white">Profile</h2>
            <p className="mt-0.5 text-xs text-[#64748b]">Editing your display name immediately updates initials on both gradient-ring avatars</p>
          </div>
          <div className="max-w-md text-xs">
            <label htmlFor="settings-display-name" className="mb-1.5 block font-medium text-[#94a3b8]">Display Name</label>
            <input id="settings-display-name" value={os.displayName} onChange={(e) => os.setDisplayName(e.target.value)} className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2 text-white focus:border-strong focus:outline-none" />
          </div>
        </section>
      </form>

      <form className="init-reveal" style={{ animationDelay: "0.08s" }} onSubmit={onChangePassword}>
        <section className="saas-card space-y-4 p-4 sm:p-5">
          <div className="border-b border-subtle pb-3">
            <h2 className="text-base font-semibold text-white">Password</h2>
            <p className="mt-0.5 text-xs text-[#64748b]">
              {os.supabaseEnabled
                ? "This updates the signed-in account password."
                : os.hasSessionPassword
                  ? "Enter the current preview password, then choose a new one. Nothing is stored or sent."
                  : "No password is set yet — leave current password blank to create one. Preview session only."}
            </p>
          </div>
          <div className="grid max-w-md gap-3 text-xs">
            {os.supabaseEnabled ? null : (
            <div>
              <label htmlFor="settings-current-password" className="mb-1.5 block font-medium text-[#94a3b8]">Current password</label>
              <input
                id="settings-current-password"
                type="password"
                autoComplete="off"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2 text-white focus:border-strong focus:outline-none"
              />
            </div>
            )}
            <div>
              <label htmlFor="settings-new-password" className="mb-1.5 block font-medium text-[#94a3b8]">New password</label>
              <input
                id="settings-new-password"
                type="password"
                autoComplete="off"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2 text-white focus:border-strong focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="settings-confirm-password" className="mb-1.5 block font-medium text-[#94a3b8]">Confirm new password</label>
              <input
                id="settings-confirm-password"
                type="password"
                autoComplete="off"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-subtle bg-canvas px-3.5 py-2 text-white focus:border-strong focus:outline-none"
              />
            </div>
            <div className="flex justify-end pt-1">
              <button type="submit" className="w-full cursor-pointer rounded-lg bg-accent-orange px-4 py-2.5 text-xs font-semibold text-[#13151a] transition-colors hover:bg-[#eda772] sm:w-auto">
                Update password
              </button>
            </div>
          </div>
        </section>
      </form>

      <div className="init-reveal flex flex-col justify-between gap-3 pt-1 sm:flex-row sm:items-center" style={{ animationDelay: "0.11s" }}>
        <span className="font-mono text-xs text-[#64748b]">
          {os.supabaseEnabled ? "Ledger changes save to your account" : "Session-only preview persistence"}
        </span>
        <div className="flex w-full items-center gap-2.5 sm:w-auto">
          <button type="button" className="flex-1 cursor-pointer rounded-lg border border-subtle bg-surface px-3.5 py-2.5 font-mono text-xs text-accent-red transition-colors hover:border-strong hover:bg-elevated sm:flex-none" onClick={() => {
            void os.signOut().then(() => navigate("/login"))
          }}>Log out</button>
          <button
            type="button"
            className="flex-1 cursor-pointer rounded-lg bg-accent-orange px-4 py-2.5 text-xs font-semibold text-[#13151a] transition-colors hover:bg-[#eda772] sm:flex-none"
            onClick={() => os.toast("Preferences saved", "Preview session only — nothing is stored", "badge-green")}
          >
            Save preferences
          </button>
        </div>
      </div>
    </main>
  )
}
