import { TrendingDown, TrendingUp } from "lucide-react"
import { Badge } from "@/components/ui/badge.tsx"
import { cn } from "@/lib/utils.ts"

export function ChangePill({
  value,
  label,
  className,
}: {
  value: number
  label: string
  className?: string
}) {
  const up = value >= 0
  const Icon = up ? TrendingUp : TrendingDown
  return (
    <Badge
      variant="outline"
      className={cn(
        "h-6 rounded-full border-0 px-2 font-medium",
        up ? "bg-positive/15 text-positive" : "bg-negative/15 text-negative",
        className
      )}
    >
      <Icon />
      {label}
    </Badge>
  )
}
