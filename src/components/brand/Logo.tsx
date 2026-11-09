import { cn } from "@/lib/utils.ts"

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <img
        src="/logo.svg"
        alt=""
        width={28}
        height={28}
        className="size-7 shrink-0"
      />
      <span className="text-[15px] font-semibold tracking-tight text-white">
        CashBoard
      </span>
    </div>
  )
}
