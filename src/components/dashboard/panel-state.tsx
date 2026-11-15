import { useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils.ts"

export type DashboardView = "ready" | "loading" | "empty"

export function readDashboardView(value: string | null): DashboardView {
  if (value === "loading" || value === "empty") return value
  return "ready"
}

export function PanelSkeleton({ className }: { className?: string }) {
  const reduce = useReducedMotion()
  return (
    <div
      data-testid="dashboard-skeleton"
      className={cn(
        "rounded-2xl bg-[#171B27]",
        reduce ? "" : "animate-pulse",
        className
      )}
    />
  )
}

export function PanelEmpty({
  title,
  detail,
}: {
  title: string
  detail: string
}) {
  return (
    <div className="flex min-h-28 flex-col justify-center gap-1 py-4">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="text-sm text-muted-foreground">{detail}</p>
    </div>
  )
}
