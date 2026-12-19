import { useId } from "react"
import { CATEGORY_META } from "@/os/dummy.ts"
import { cn } from "@/lib/utils.ts"

export function BrandMark({ className, label = "CashBoard App Icon" }: { className?: string; label?: string }) {
  const uid = useId()
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label={label} className={cn("h-full w-full", className)}>
      <defs>
        <linearGradient id={`${uid}-plate`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2a3040" />
          <stop offset="55%" stopColor="#1b1f29" />
          <stop offset="100%" stopColor="#13161e" />
        </linearGradient>
        <linearGradient id={`${uid}-orange`} x1="12" y1="13" x2="20" y2="51" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f7c496" />
          <stop offset="55%" stopColor="#e59960" />
          <stop offset="100%" stopColor="#cf783e" />
        </linearGradient>
        <linearGradient id={`${uid}-top`} x1="26" y1="15" x2="52" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient id={`${uid}-mid`} x1="35" y1="28" x2="52" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>
        <linearGradient id={`${uid}-bot`} x1="26" y1="41" x2="52" y2="49" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${uid}-plate)`} />
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="14.25" stroke="white" strokeOpacity="0.1" strokeWidth="1.5" />
      <rect x="12" y="13" width="8" height="38" rx="4" fill={`url(#${uid}-orange)`} />
      <rect x="26" y="15" width="26" height="8" rx="4" fill={`url(#${uid}-top)`} />
      <rect x="35" y="28" width="17" height="8" rx="4" fill={`url(#${uid}-mid)`} />
      <rect x="26" y="41" width="26" height="8" rx="4" fill={`url(#${uid}-bot)`} />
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
