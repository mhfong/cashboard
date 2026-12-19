import { TransactionModal } from "@/components/os/TransactionModal.tsx"
import { useBackdropClose } from "@/lib/use-backdrop-close.ts"
import { cn } from "@/lib/utils.ts"
import { formatSignedHkdDec } from "@/os/format.ts"
import { categoryMeta } from "@/os/logic.ts"
import { useOs } from "@/os/store.tsx"
import { useTransactionActions } from "@/os/use-transaction-actions.ts"

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

function highlightJson(obj: unknown) {
  return escapeHtml(JSON.stringify(obj, null, 2)).replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g,
    (match) => {
      let cls = "text-accent-orange"
      if (/^"/.test(match)) cls = /:$/.test(match) ? "text-accent-blue" : "text-accent-green"
      else if (/true|false/.test(match)) cls = "text-accent-purple"
      else if (/null/.test(match)) cls = "text-[#7c8ea6]"
      return `<span class="${cls}">${match}</span>`
    }
  )
}

function expenseStatusBadge(status: string) {
  const key = status.trim().toLowerCase()
  if (key === "paid") return { label: "Paid", cls: "badge-green" }
  if (key === "pending") return { label: "Pending", cls: "badge-amber" }
  return null
}

export function GlobalTransactionOverlays() {
  const os = useOs()
  const { saveTx, openEdit, deleteTx } = useTransactionActions()
  const drawerBackdrop = useBackdropClose(() => os.setTxDrawerId(null))

  const drawerTx = os.transactions.find((tx) => tx.id === os.txDrawerId) ?? null
  const drawerStatus =
    drawerTx && drawerTx.amount > 0 ? null : drawerTx ? expenseStatusBadge(drawerTx.status) : null

  return (
    <>
      {os.txModal ? (
        <TransactionModal
          draft={os.txModal}
          todayISO={os.todayISO}
          transactions={os.transactions}
          creditCards={os.creditCards}
          cashAccounts={os.cashAccounts}
          octopusConfig={os.octopusConfig}
          onChange={os.setTxModal}
          onClose={() => os.setTxModal(null)}
          onSave={saveTx}
          onDelete={deleteTx}
        />
      ) : null}

      <div
        className={cn("modal-backdrop fixed inset-0 z-40", drawerTx ? "" : "hidden")}
        {...drawerBackdrop}
      />
      <aside
        role={drawerTx ? "dialog" : undefined}
        aria-modal={drawerTx ? "true" : undefined}
        aria-label={drawerTx ? "Transaction Details" : undefined}
        aria-hidden={!drawerTx}
        className={cn(
          "premium-sidebar fixed top-0 right-0 z-50 flex h-screen w-full max-w-md translate-x-full flex-col justify-between border-l border-strong/70 p-5 shadow-2xl transition-transform duration-200",
          drawerTx && "translate-x-0"
        )}
      >
        {drawerTx ? (
          <>
            <div className="space-y-4 overflow-y-auto">
              <div className="flex items-start justify-between gap-3 border-b border-subtle pb-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {drawerStatus ? (
                      <span className={cn("rounded px-2 py-0.5 font-mono text-[10px]", drawerStatus.cls)}>
                        {drawerStatus.label}
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        "rounded px-2 py-0.5 font-mono text-[10px]",
                        categoryMeta(drawerTx.category).badge
                      )}
                    >
                      {drawerTx.category}
                    </span>
                  </div>
                  <h3 className="mt-2 break-words text-sm font-semibold text-white">
                    {drawerTx.description}
                  </h3>
                  <p className="mt-0.5 font-mono text-[11px] text-[#7c8ea6]">{drawerTx.id}</p>
                </div>
                <button
                  type="button"
                  aria-label="Close transaction drawer"
                  className="cursor-pointer rounded-md px-1.5 py-0.5 font-mono text-[#94a3b8] hover:bg-elevated hover:text-white"
                  onClick={() => os.setTxDrawerId(null)}
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-subtle bg-surface p-3">
                  <div className="font-mono text-[10px] text-[#7c8ea6] uppercase">Amount</div>
                  <div
                    className={cn(
                      "mt-0.5 font-mono text-sm font-bold tabular-nums",
                      drawerTx.amount < 0 ? "text-accent-red" : "text-accent-green"
                    )}
                  >
                    {formatSignedHkdDec(drawerTx.amount)}
                  </div>
                </div>
                <div className="rounded-xl border border-subtle bg-surface p-3">
                  <div className="font-mono text-[10px] text-[#7c8ea6] uppercase">Date</div>
                  <div className="mt-1 font-mono text-xs font-semibold text-white">
                    {drawerTx.date}
                  </div>
                </div>
                <div className="rounded-xl border border-subtle bg-surface p-3">
                  <div className="font-mono text-[10px] text-[#7c8ea6] uppercase">
                    Payment Method
                  </div>
                  <div className="mt-1 truncate font-mono text-xs font-semibold text-white">
                    {drawerTx.source}
                  </div>
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#94a3b8]">JSON Record Payload</span>
                  <button
                    type="button"
                    className="cursor-pointer rounded-md border border-strong bg-elevated px-2.5 py-1 font-mono text-[10px] text-white hover:bg-[#2c3140]"
                    onClick={() => {
                      void navigator.clipboard.writeText(JSON.stringify(drawerTx, null, 2))
                      os.toast("JSON Copied", "Transaction record copied to clipboard", "badge-blue")
                    }}
                  >
                    Copy JSON
                  </button>
                </div>
                <pre
                  className="overflow-x-auto rounded-xl border border-subtle bg-[#0e1014] p-3.5 font-mono text-[11px] leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: highlightJson(drawerTx) }}
                />
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 border-t border-subtle pt-3">
              <button
                type="button"
                className="flex-1 cursor-pointer rounded-lg border border-subtle bg-surface py-2.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-strong hover:bg-elevated hover:text-white"
                onClick={() => os.setTxDrawerId(null)}
              >
                Close Drawer
              </button>
              <button
                type="button"
                className="flex-1 cursor-pointer rounded-lg bg-accent-orange py-2.5 text-xs font-semibold text-[#13151a] transition-colors hover:bg-[#eda772]"
                onClick={() => {
                  const target = drawerTx
                  os.setTxDrawerId(null)
                  openEdit(target)
                }}
              >
                Edit Transaction
              </button>
            </div>
          </>
        ) : null}
      </aside>
    </>
  )
}
