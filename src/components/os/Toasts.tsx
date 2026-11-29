import { useOs } from "@/os/store.tsx"

export function Toasts() {
  const { toasts, dismissToast } = useOs()
  return (
    <div className="pointer-events-none fixed right-5 bottom-20 z-50 flex flex-col gap-2 lg:bottom-5">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto w-full max-w-xs rounded-xl border border-strong bg-surface/95 p-3 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white">{toast.title}</span>
            <div className="flex shrink-0 items-center gap-1.5">
              {toast.onUndo ? (
                <button
                  type="button"
                  className="cursor-pointer rounded-md border border-accent-orange/40 bg-accent-orange/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-accent-orange uppercase hover:bg-accent-orange/20"
                  onClick={() => {
                    const undo = toast.onUndo
                    dismissToast(toast.id)
                    undo?.()
                  }}
                >
                  Undo
                </button>
              ) : null}
              <span className={`rounded px-1.5 py-0.5 font-mono text-[9px] ${toast.badge}`}>CashBoard</span>
            </div>
          </div>
          {toast.message ? <div className="mt-1 text-[11px] leading-snug text-[#94a3b8]">{toast.message}</div> : null}
        </div>
      ))}
    </div>
  )
}
