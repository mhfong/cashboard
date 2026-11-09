import { cn } from "@/lib/utils.ts"

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="grid size-7 grid-cols-2 gap-[3px]" aria-hidden>
        <span className="rounded-[3px] bg-white" />
        <span className="rounded-[3px] bg-white/80" />
        <span className="rounded-[3px] bg-white/80" />
        <span className="rounded-[3px] bg-white" />
      </span>
      <span className="text-[15px] font-semibold tracking-tight text-white">
        Ledger
      </span>
    </div>
  )
}
