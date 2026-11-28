import { useOs } from "@/os/store.tsx"

export function Toasts() {
  const { toasts } = useOs()
  return (
    <div className="pointer-events-none fixed right-5 bottom-20 z-50 flex flex-col gap-2 lg:bottom-5">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto w-full max-w-xs rounded-xl border border-strong bg-surface/95 p-3 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white">{toast.title}</span>
            <span className={`rounded px-1.5 py-0.5 font-mono text-[9px] ${toast.badge}`}>CashBoard</span>
          </div>
          {toast.message ? <div className="mt-1 text-[11px] leading-snug text-[#94a3b8]">{toast.message}</div> : null}
        </div>
      ))}
    </div>
  )
}
