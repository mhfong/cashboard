import { describe, expect, it } from "vitest"
import {
  actionHistoryFromRow,
  nextRedoEntry,
  nextUndoEntry,
  pushActionHistory,
  rowFromActionHistory,
  type ActionHistoryEntry,
} from "@/os/action-history.ts"

function sampleEntry(id: string, status: "applied" | "undone" = "applied"): ActionHistoryEntry {
  return {
    id,
    label: `Action ${id}`,
    action: { type: "pending-dismiss", pendingKeys: [`monthly-bill:2026-12:${id}`] },
    status,
    createdAt: "2026-12-06T02:00:00.000Z",
  }
}

describe("action-history", () => {
  it("round-trips rows between ActionHistoryEntry and Supabase table payload", () => {
    const entry = sampleEntry("a1")
    const row = rowFromActionHistory(entry, "owner-1")
    expect(row.action_type).toBe("pending-dismiss")
    expect(row.status).toBe("applied")
    expect(actionHistoryFromRow(row)).toEqual(entry)
    expect(actionHistoryFromRow({ ...row, action_type: "unknown" })).toBeNull()
  })

  it("resolves nextUndoEntry and nextRedoEntry in standard stack order", () => {
    const list = [sampleEntry("a1", "applied"), sampleEntry("a2", "undone"), sampleEntry("a3", "undone")]
    expect(nextUndoEntry(list)?.id).toBe("a1")
    expect(nextRedoEntry(list)?.id).toBe("a2")
  })

  it("clears undone redo entries and trims oldest entries when pushing beyond max", () => {
    const initial = [
      sampleEntry("a1", "applied"),
      sampleEntry("a2", "applied"),
      sampleEntry("a3", "undone"),
    ]
    const { next, removedIds } = pushActionHistory(initial, sampleEntry("a4", "applied"), 2)
    expect(next.map((e) => e.id)).toEqual(["a2", "a4"])
    expect(removedIds).toEqual(["a3", "a1"])
  })
})
