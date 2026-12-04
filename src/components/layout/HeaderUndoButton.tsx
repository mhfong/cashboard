import { Undo2 } from "lucide-react"

export function HeaderUndoButton({
  canUndo,
  label,
  onUndo,
}: {
  canUndo: boolean
  label: string | null
  onUndo: () => void
}) {
  const title = canUndo && label ? `Undo ${label}` : "Nothing to undo"
  return (
    <button
      type="button"
      aria-label="Undo last change"
      title={title}
      disabled={!canUndo}
      className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-subtle bg-surface text-[#94a3b8] transition-colors hover:border-strong hover:bg-elevated hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
      onClick={onUndo}
    >
      <Undo2 className="h-3.5 w-3.5" strokeWidth={2.1} aria-hidden="true" />
    </button>
  )
}
