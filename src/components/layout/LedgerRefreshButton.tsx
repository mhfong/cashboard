import { cn } from "@/lib/utils.ts"

export function LedgerRefreshButton({ busy, onRefresh }: { busy: boolean; onRefresh: () => void }) {
  return (
    <button
      type="button"
      aria-label="Refresh ledger"
      title="Refresh ledger"
      disabled={busy}
      aria-busy={busy}
      className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-subtle bg-surface text-[#94a3b8] transition-colors hover:border-strong hover:bg-elevated hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
      onClick={onRefresh}
    >
      <svg
        className={cn("h-3.5 w-3.5", busy && "animate-spin")}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <path d="M21 3v6h-6" />
      </svg>
    </button>
  )
}
