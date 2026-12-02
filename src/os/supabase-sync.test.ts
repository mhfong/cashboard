import { describe, expect, it } from "vitest"
import { requireAffectedRows } from "@/os/supabase-sync.ts"

describe("ledger write acknowledgement", () => {
  it("accepts a write only when every row comes back", () => {
    expect(() => requireAffectedRows([{ id: "a" }, { id: "b" }], 2)).not.toThrow()
  })

  it("rejects a write that updates no rows", () => {
    expect(() => requireAffectedRows([], 1)).toThrow(/Could not save to your ledger/)
    expect(() => requireAffectedRows(null, 1)).toThrow(/Could not save to your ledger/)
  })
})
