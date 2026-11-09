import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button.tsx"
import { Input } from "@/components/ui/input.tsx"
import { Label } from "@/components/ui/label.tsx"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx"
import { Slider } from "@/components/ui/slider.tsx"
import { CATEGORIES } from "@/data/sample.ts"
import { useLedger } from "@/components/ledger/ledger-state.tsx"
import type { QuickAddMode } from "@/lib/money.ts"
import { cn } from "@/lib/utils.ts"

export function QuickAddCard() {
  const { addTransaction } = useLedger()
  const [mode, setMode] = useState<QuickAddMode>("pay")
  const [amount, setAmount] = useState("")
  const [category, setCategory] = useState<string>(CATEGORIES[0])
  const [allocation, setAllocation] = useState(50)
  const [error, setError] = useState<string | null>(null)

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = addTransaction({ mode, amount, category })
    if (!result.ok) {
      setError(result.error)
      return
    }
    setAmount("")
    setError(null)
  }

  return (
    <section className="ledger-card p-5">
      <h2 className="text-base font-medium text-white">Next Card Payment</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Quick Add Transaction
      </p>
      <form className="mt-4 space-y-3" onSubmit={onSubmit}>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/30 p-1">
          <Button
            type="button"
            variant="ghost"
            aria-pressed={mode === "pay"}
            className={cn(
              "h-8 rounded-lg text-muted-foreground hover:bg-white/5 hover:text-white",
              mode === "pay" && "bg-white/10 text-white"
            )}
            onClick={() => setMode("pay")}
          >
            Pay
          </Button>
          <Button
            type="button"
            variant="ghost"
            aria-pressed={mode === "transfer"}
            className={cn(
              "h-8 rounded-lg text-muted-foreground hover:bg-white/5 hover:text-white",
              mode === "transfer" && "bg-white/10 text-white"
            )}
            onClick={() => setMode("transfer")}
          >
            Transfer
          </Button>
        </div>
        <div className="ledger-inset px-3 py-2.5">
          <Label htmlFor="quick-add-amount">Amount</Label>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-sm text-muted-foreground">HK$</span>
            <Input
              id="quick-add-amount"
              inputMode="decimal"
              value={amount}
              placeholder="0.00"
              onChange={(event) => {
                setAmount(event.target.value)
                setError(null)
              }}
              className="h-8 border-0 bg-transparent px-0 text-base text-white shadow-none focus-visible:ring-0 md:text-base"
            />
          </div>
        </div>
        <div className="ledger-inset px-3 py-2.5">
          <Label htmlFor="quick-add-category">Category</Label>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger
              id="quick-add-category"
              className="mt-1 h-8 w-full border-0 bg-transparent px-0 text-white shadow-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATEGORIES.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-3 pt-1">
          <Slider
            aria-label="Allocation"
            min={0}
            max={100}
            step={1}
            value={[allocation]}
            onValueChange={(next) => {
              const value = next[0]
              if (typeof value === "number") {
                setAllocation(value)
              }
            }}
          />
          <span className="w-10 text-right text-sm text-muted-foreground tabular-nums">
            {allocation}%
          </span>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-negative">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="ledger-glow w-full">
          Add Transaction
        </Button>
      </form>
    </section>
  )
}
