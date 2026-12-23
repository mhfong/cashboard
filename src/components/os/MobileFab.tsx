import { ArrowUp } from "lucide-react"
import { useEffect, useState } from "react"
import { useLocation, useNavigate } from "react-router"
import { canonicalPaymentMethod } from "@/os/payment-methods.ts"
import { useOs } from "@/os/store.tsx"
import { cn } from "@/lib/utils.ts"

const ITEMS = [
  { to: "/dashboard", label: "Dashboard", tx: "0px", ty: "-124px", delay: "0ms", color: "var(--accent-purple)", border: "color-mix(in srgb, var(--accent-purple) 45%, transparent)", active: "color-mix(in srgb, var(--accent-purple) 22%, transparent)", glow: "color-mix(in srgb, var(--accent-purple) 45%, transparent)", icon: '<path d="M21.21 15.89A10 10 0 1 1 8 2.83"></path><path d="M22 12A10 10 0 0 0 12 2v10z"></path>' },
  { to: "/transactions", label: "Transactions", tx: "-47px", ty: "-115px", delay: "30ms", color: "var(--accent-blue)", border: "color-mix(in srgb, var(--accent-blue) 45%, transparent)", active: "color-mix(in srgb, var(--accent-blue) 22%, transparent)", glow: "color-mix(in srgb, var(--accent-blue) 45%, transparent)", icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line>' },
  { to: "/billing", label: "Billing", tx: "-88px", ty: "-88px", delay: "60ms", color: "var(--accent-amber)", border: "color-mix(in srgb, var(--accent-amber) 45%, transparent)", active: "color-mix(in srgb, var(--accent-amber) 22%, transparent)", glow: "color-mix(in srgb, var(--accent-amber) 45%, transparent)", icon: '<rect x="2" y="5" width="20" height="14" rx="2"></rect><line x1="2" y1="10" x2="22" y2="10"></line>' },
  { to: "/investment", label: "Investment", tx: "-115px", ty: "-47px", delay: "90ms", color: "var(--accent-green)", border: "color-mix(in srgb, var(--accent-green) 45%, transparent)", active: "color-mix(in srgb, var(--accent-green) 22%, transparent)", glow: "color-mix(in srgb, var(--accent-green) 45%, transparent)", icon: '<path d="M12 16v5"></path><path d="M16 14v7"></path><path d="M20 10v11"></path><path d="m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15"></path><path d="M4 18v3"></path><path d="M8 14v7"></path>' },
  { to: "/settings", label: "Settings", tx: "-124px", ty: "0px", delay: "120ms", color: "var(--text-soft)", border: "color-mix(in srgb, var(--accent-slate) 45%, transparent)", active: "color-mix(in srgb, var(--accent-slate) 22%, transparent)", glow: "color-mix(in srgb, var(--accent-slate) 45%, transparent)", icon: '<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>' },
]

export function MobileFab() {
  const navigate = useNavigate()
  const location = useLocation()
  const { setTxModal, todayISO, resetPageFilters, creditCards, pendingConfirmations } = useOs()
  const [open, setOpen] = useState(false)
  const [ripple, setRipple] = useState(false)
  const [showTop, setShowTop] = useState(false)
  const pendingCount = pendingConfirmations.length
  const badgeByRoute: Partial<Record<string, number>> = {
    "/transactions": pendingCount,
  }
  const hasAnyNotification = Object.values(badgeByRoute).some((count) => (count ?? 0) > 0)
  const showAddTxFab = location.pathname === "/transactions"

  useEffect(() => {
    function onScroll() {
      setShowTop((window.scrollY || document.documentElement.scrollTop || 0) > 240)
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  function toggleMenu() {
    setOpen((value) => {
      const next = !value
      if (next) {
        setRipple(false)
        requestAnimationFrame(() => setRipple(true))
      }
      return next
    })
  }

  return (
    <>
      {showTop && !open ? (
        <button
          type="button"
          aria-label="Back to top"
          title="Back to top"
          className={cn(
            "fixed right-[23px] z-40 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-strong bg-surface/95 text-ink-soft shadow-xl backdrop-blur-md transition-all hover:border-accent-orange/60 hover:bg-elevated hover:text-ink active:scale-95",
            showAddTxFab ? "bottom-[144px]" : "bottom-[82px]"
          )}
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      ) : null}
      {showAddTxFab ? (
        <button
          type="button"
          aria-label="Add New Transaction"
          title="Add New Transaction"
          className={cn(
            "tx-add-fab fixed right-5 bottom-[82px] z-40 flex h-[50px] w-[50px] cursor-pointer items-center justify-center rounded-full",
            open && "fab-menu-open-hide"
          )}
          onClick={() => {
            const firstCard = creditCards[0]?.name ? canonicalPaymentMethod(creditCards[0].name) : ""
            setTxModal({
              id: null,
              flow: "expense",
              date: todayISO,
              amount: "",
              description: "",
              category: "Food",
              status: firstCard ? "Pending" : "Paid",
              source: firstCard || "FPS",
            })
          }}
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
      ) : null}
      <div
        className={cn("fab-backdrop fixed inset-0 z-40", open && "is-open")}
        onClick={() => setOpen(false)}
      />
      <div className={cn("fab-menu-root fixed right-5 bottom-5 z-50 select-none", open && "is-open")} aria-label="Quick Page Navigation">
        <span className={cn("fab-ripple absolute inset-0 rounded-full", ripple && "animate")} />
        {ITEMS.map((item) => {
          const badgeCount = badgeByRoute[item.to] ?? 0
          return (
            <button
              key={item.to}
              type="button"
              aria-label={item.label}
              title={badgeCount > 0 ? `${item.label} (${badgeCount} pending)` : item.label}
              className={cn("fab-item-btn flex cursor-pointer items-center justify-center", location.pathname === item.to && "is-active-route")}
              style={{
                ["--tx" as string]: item.tx,
                ["--ty" as string]: item.ty,
                ["--fab-delay" as string]: item.delay,
                ["--fab-color" as string]: item.color,
                ["--fab-border" as string]: item.border,
                ["--fab-active-bg" as string]: item.active,
                ["--fab-glow" as string]: item.glow,
              }}
              onClick={() => {
                setOpen(false)
                resetPageFilters()
                navigate(item.to)
              }}
            >
              <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" dangerouslySetInnerHTML={{ __html: item.icon }} />
              {badgeCount > 0 ? (
                <span
                  data-testid="transactions-pending-badge"
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1 -right-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border border-chrome bg-accent-red px-1 font-mono text-[9px] font-bold leading-none text-white tabular-nums shadow-sm"
                >
                  {badgeCount > 99 ? "99+" : badgeCount}
                </span>
              ) : null}
            </button>
          )
        })}
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "Close Quick Menu" : "Open Quick Menu"}
          className="fab-main-btn relative z-10 flex h-[50px] w-[50px] cursor-pointer items-center justify-center rounded-full"
          onClick={toggleMenu}
        >
          {hasAnyNotification ? (
            <span
              data-testid="fab-menu-noti-dot"
              aria-label="Notifications available"
              className="pointer-events-none absolute top-0 right-0 h-3 w-3 rounded-full border-2 border-chrome bg-accent-red shadow-sm"
            />
          ) : null}
          <svg className="fab-main-icon fab-icon-menu h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <line x1="4" x2="20" y1="12" y2="12" />
            <line x1="4" x2="20" y1="6" y2="6" />
            <line x1="4" x2="20" y1="18" y2="18" />
          </svg>
          <svg className="fab-main-icon fab-icon-close h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </>
  )
}
