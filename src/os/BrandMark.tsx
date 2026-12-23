import { useId } from "react"
import { CATEGORY_META } from "@/os/dummy.ts"
import { cn } from "@/lib/utils.ts"

export function BrandMark({ className, label = "CashBoard App Icon" }: { className?: string; label?: string }) {
  const uid = useId()
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label={label} className={cn("h-full w-full", className)}>
      <defs>
        <linearGradient id={`${uid}-plate`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--brand-plate-1)" />
          <stop offset="55%" stopColor="var(--brand-plate-2)" />
          <stop offset="100%" stopColor="var(--brand-plate-3)" />
        </linearGradient>
        <linearGradient id={`${uid}-orange`} x1="12" y1="13" x2="20" y2="51" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--brand-bar-accent-1)" />
          <stop offset="55%" stopColor="var(--brand-bar-accent-2)" />
          <stop offset="100%" stopColor="var(--brand-bar-accent-3)" />
        </linearGradient>
        <linearGradient id={`${uid}-top`} x1="26" y1="15" x2="52" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--brand-bar-top-1)" />
          <stop offset="100%" stopColor="var(--brand-bar-top-2)" />
        </linearGradient>
        <linearGradient id={`${uid}-mid`} x1="35" y1="28" x2="52" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--brand-bar-mid-1)" />
          <stop offset="100%" stopColor="var(--brand-bar-mid-2)" />
        </linearGradient>
        <linearGradient id={`${uid}-bot`} x1="26" y1="41" x2="52" y2="49" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--brand-bar-bot-1)" />
          <stop offset="100%" stopColor="var(--brand-bar-bot-2)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${uid}-plate)`} />
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="14.25" stroke="var(--brand-stroke)" strokeWidth="1.5" />
      <rect
        x="4.25"
        y="4.25"
        width="55.5"
        height="55.5"
        rx="11"
        stroke="var(--brand-stroke)"
        strokeWidth="0.75"
        opacity="var(--brand-inlay-opacity)"
      />
      <polygon
        points="54,10 56.4,12.4 54,14.8 51.6,12.4"
        fill={`url(#${uid}-orange)`}
        opacity="var(--brand-inlay-opacity)"
      />
      <rect x="12" y="13" width="8" height="38" rx="4" fill={`url(#${uid}-orange)`} />
      <rect x="26" y="15" width="26" height="8" rx="4" fill={`url(#${uid}-top)`} />
      <rect x="35" y="28" width="17" height="8" rx="4" fill={`url(#${uid}-mid)`} />
      <rect x="26" y="41" width="26" height="8" rx="4" fill={`url(#${uid}-bot)`} />
    </svg>
  )
}

export function SovereignCrest({ className = "h-4 w-4" }: { className?: string }) {
  const uid = useId()
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient id={`${uid}-g`} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--gold-bright)" />
          <stop offset="52%" stopColor="var(--gold-mid)" />
          <stop offset="100%" stopColor="var(--gold-deep)" />
        </linearGradient>
      </defs>
      <path d="M12 2L22 12L12 22L2 12L12 2Z" stroke={`url(#${uid}-g)`} strokeWidth="1.35" strokeLinejoin="round" />
      <rect x="6.7" y="6.7" width="10.6" height="10.6" stroke={`url(#${uid}-g)`} strokeWidth="1.05" strokeLinejoin="round" />
      <path d="M12 7.4L16.6 12L12 16.6L7.4 12L12 7.4Z" fill={`url(#${uid}-g)`} fillOpacity="0.22" stroke={`url(#${uid}-g)`} strokeWidth="1.05" />
      <circle cx="12" cy="12" r="1.45" fill={`url(#${uid}-g)`} />
    </svg>
  )
}

export function GradientAvatar({
  initials,
  sizeClass = "h-9 w-9",
  textClass = "text-[12px]",
}: {
  initials: string
  sizeClass?: string
  textClass?: string
}) {
  return (
    <div className={cn("op-avatar-ring", sizeClass)}>
      <div className={cn("op-avatar-inner", textClass)}>{initials}</div>
    </div>
  )
}

export function CategoryIcon({ name, className = "h-4 w-4" }: { name: string; className?: string }) {
  const meta = CATEGORY_META[name] ?? CATEGORY_META.Others
  return (
    <svg
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.95"
      strokeLinecap="round"
      strokeLinejoin="round"
      dangerouslySetInnerHTML={{ __html: meta?.icon ?? "" }}
    />
  )
}
