import { CATEGORY_META } from "@/os/dummy.ts"
import { cn } from "@/lib/utils.ts"

export function BrandMark({ className, label = "CashBoard App Icon" }: { className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label={label} className={cn("h-full w-full", className)}>
      <rect width="64" height="64" rx="15" fill="#1e212a" />
      <rect x="12" y="13" width="8" height="38" rx="4" fill="#e59960" />
      <rect x="26" y="15" width="26" height="8" rx="4" fill="#e2e8f0" />
      <rect x="35" y="28" width="17" height="8" rx="4" fill="#a78bfa" />
      <rect x="26" y="41" width="26" height="8" rx="4" fill="#94a3b8" />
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
