import { describe, expect, it } from "vitest"
import { validatePasswordChange } from "@/os/logic.ts"

describe("validatePasswordChange", () => {
  it("sets a password when none exists yet", () => {
    expect(
      validatePasswordChange({
        current: "",
        next: "preview-pass",
        confirm: "preview-pass",
        existing: "",
      })
    ).toEqual({ ok: true, password: "preview-pass" })
  })

  it("rejects a typed current password when none is set", () => {
    const result = validatePasswordChange({
      current: "guess",
      next: "preview-pass",
      confirm: "preview-pass",
      existing: "",
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.title).toBe("Current password incorrect")
  })

  it("requires the current password to match", () => {
    const result = validatePasswordChange({
      current: "wrong-pass",
      next: "preview-next",
      confirm: "preview-next",
      existing: "preview-pass",
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.title).toBe("Current password incorrect")
  })

  it("rejects a short password and a mismatched confirmation", () => {
    expect(
      validatePasswordChange({
        current: "",
        next: "short",
        confirm: "short",
        existing: "",
      }).ok
    ).toBe(false)
    const mismatch = validatePasswordChange({
      current: "preview-pass",
      next: "preview-next",
      confirm: "preview-other",
      existing: "preview-pass",
    })
    expect(mismatch.ok).toBe(false)
    if (!mismatch.ok) expect(mismatch.title).toBe("Passwords do not match")
  })

  it("rejects reusing the current password", () => {
    const result = validatePasswordChange({
      current: "preview-pass",
      next: "preview-pass",
      confirm: "preview-pass",
      existing: "preview-pass",
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.title).toBe("Choose a different password")
  })
})
