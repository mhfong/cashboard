import { describe, expect, it, vi } from "vitest"
import { installLegacyHashRedirect, legacyDocumentToHash } from "@/os/hash-route.ts"
import { routerBasename } from "@/os/supabase.ts"

const pages = "/cashboard/"

describe("hash routes", () => {
  it("moves a legacy pages path onto the hash and leaves the vite base off it", () => {
    expect(routerBasename(pages)).toBe("/cashboard")
    expect(legacyDocumentToHash({ pathname: "/cashboard/billing", search: "", hash: "" }, pages)).toBe(
      "/cashboard/#/billing"
    )
    for (const route of ["dashboard", "transactions", "billing", "investment", "settings", "login"]) {
      const next = legacyDocumentToHash({ pathname: `/cashboard/${route}`, search: "", hash: "" }, pages)
      expect(next).toBe(`/cashboard/#/${route}`)
      expect(next).not.toContain("#/cashboard")
    }
  })

  it("keeps an existing hash route and the pages root", () => {
    expect(
      legacyDocumentToHash({ pathname: "/cashboard/billing", search: "", hash: "#/dashboard" }, pages)
    ).toBeNull()
    expect(legacyDocumentToHash({ pathname: "/cashboard/", search: "", hash: "" }, pages)).toBeNull()
    expect(legacyDocumentToHash({ pathname: "/cashboard", search: "", hash: "" }, pages)).toBeNull()
    expect(legacyDocumentToHash({ pathname: "/cashboard/index.html", search: "", hash: "" }, pages)).toBeNull()
    expect(legacyDocumentToHash({ pathname: "/other", search: "", hash: "" }, pages)).toBeNull()
  })

  it("keeps the query string and strips a trailing slash", () => {
    expect(
      legacyDocumentToHash({ pathname: "/cashboard/login/", search: "?next=1", hash: "" }, pages)
    ).toBe("/cashboard/?next=1#/login")
  })

  it("uses a hash on the dev server root", () => {
    expect(routerBasename("/")).toBeUndefined()
    expect(legacyDocumentToHash({ pathname: "/billing", search: "", hash: "" }, "/")).toBe("/#/billing")
    expect(legacyDocumentToHash({ pathname: "/", search: "", hash: "" }, "/")).toBeNull()
  })

  it("rewrites the document url without requesting the old path again", () => {
    const replaceState = vi.fn()
    const moved = installLegacyHashRedirect(
      { pathname: "/cashboard/billing", search: "", hash: "" },
      { replaceState },
      pages
    )
    expect(moved).toBe(true)
    expect(replaceState).toHaveBeenCalledWith(null, "", "/cashboard/#/billing")

    replaceState.mockClear()
    expect(
      installLegacyHashRedirect({ pathname: "/cashboard/", search: "", hash: "#/billing" }, { replaceState }, pages)
    ).toBe(false)
    expect(replaceState).not.toHaveBeenCalled()
  })
})
