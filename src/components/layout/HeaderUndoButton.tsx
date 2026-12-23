import { Redo2, Undo2 } from "lucide-react"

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
      className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-subtle bg-surface text-ink-secondary transition-colors hover:border-strong hover:bg-elevated hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
      onClick={onUndo}
    >
      <Undo2 className="h-3.5 w-3.5" strokeWidth={2.1} aria-hidden="true" />
    </button>
  )
}

export function HeaderRedoButton({
  canRedo,
  label,
  onRedo,
}: {
  canRedo: boolean
  label: string | null
  onRedo: () => void
}) {
  const title = canRedo && label ? `Redo ${label}` : "Nothing to redo"
  return (
    <button
      type="button"
      aria-label="Redo last undone change"
      title={title}
      disabled={!canRedo}
      className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-subtle bg-surface text-ink-secondary transition-colors hover:border-strong hover:bg-elevated hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
      onClick={onRedo}
    >
      <Redo2 className="h-3.5 w-3.5" strokeWidth={2.1} aria-hidden="true" />
    </button>
  )
}
