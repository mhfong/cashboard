import { describe, expect, it } from "vitest"
import {
  matchesEntertainmentPattern,
  parseEntertainmentRemapFile,
  remapImportedCategory,
} from "@/os/category-remap.ts"

describe("matchesEntertainmentPattern", () => {
  it("matches committed generic tokens and model codes", () => {
    expect(matchesEntertainmentPattern("fixture beyblade")).toBe(true)
    expect(matchesEntertainmentPattern("fixture concert")).toBe(true)
    expect(matchesEntertainmentPattern("fixture kktix")).toBe(true)
    expect(matchesEntertainmentPattern("fixture merch")).toBe(true)
    expect(matchesEntertainmentPattern("fixture popmart")).toBe(true)
    expect(matchesEntertainmentPattern("fixture soven")).toBe(true)
    expect(matchesEntertainmentPattern("fixture movie")).toBe(true)
    expect(matchesEntertainmentPattern("fixture mcl")).toBe(true)
    expect(matchesEntertainmentPattern("fixture broadway")).toBe(true)
    expect(matchesEntertainmentPattern("fixture popcorn")).toBe(true)
    expect(matchesEntertainmentPattern("fixture gacha")).toBe(true)
    expect(matchesEntertainmentPattern("fixture steam")).toBe(true)
    expect(matchesEntertainmentPattern("fixture wargame")).toBe(true)
    expect(matchesEntertainmentPattern("fixture bookyay")).toBe(true)
    expect(matchesEntertainmentPattern("fixture clubhouse")).toBe(true)
    expect(matchesEntertainmentPattern("fixture partyroom")).toBe(true)
    expect(matchesEntertainmentPattern("fixture pokemon")).toBe(true)
    expect(matchesEntertainmentPattern("fixture pokefest")).toBe(true)
    expect(matchesEntertainmentPattern("fixture riot")).toBe(true)
    expect(matchesEntertainmentPattern("fixture ux21")).toBe(true)
    expect(matchesEntertainmentPattern("fixture CX18")).toBe(true)
    expect(matchesEntertainmentPattern("bx54")).toBe(true)
  })

  it("matches exact party show live film and game after trim", () => {
    expect(matchesEntertainmentPattern(" party ")).toBe(true)
    expect(matchesEntertainmentPattern("SHOW")).toBe(true)
    expect(matchesEntertainmentPattern("live")).toBe(true)
    expect(matchesEntertainmentPattern("film")).toBe(true)
    expect(matchesEntertainmentPattern("game")).toBe(true)
  })

  it("does not treat nearby words as exact film show live party or game", () => {
    expect(matchesEntertainmentPattern("film photo")).toBe(false)
    expect(matchesEntertainmentPattern("cardshow")).toBe(false)
    expect(matchesEntertainmentPattern("fixture live extra")).toBe(false)
    expect(matchesEntertainmentPattern("fixture party extra")).toBe(false)
    expect(matchesEntertainmentPattern("fixture game extra")).toBe(false)
  })
})

describe("remapImportedCategory", () => {
  it("remaps Other expense rows that match a generic pattern", () => {
    expect(remapImportedCategory("Other", "expense", "fixture beyblade")).toBe("Entertainment")
    expect(remapImportedCategory("Others", "Expense", "  Concert  ")).toBe("Entertainment")
  })

  it("never remaps film photo or cardshow", () => {
    expect(remapImportedCategory("Other", "expense", "film photo")).toBe("Other")
    expect(remapImportedCategory("Other", "expense", "  FILM PHOTO  ")).toBe("Other")
    expect(remapImportedCategory("Others", "expense", "cardshow")).toBe("Others")
  })

  it("does not change income or non-Other categories", () => {
    expect(remapImportedCategory("Other", "income", "fixture concert")).toBe("Other")
    expect(remapImportedCategory("Food", "expense", "fixture concert")).toBe("Food")
    expect(remapImportedCategory("Travel", "expense", "fixture steam")).toBe("Travel")
    expect(remapImportedCategory("Card Collecting", "expense", "fixture merch")).toBe("Card Collecting")
  })

  it("applies an exact-description allowlist without substring matches", () => {
    const options = { allowlist: ["fixture-allowlist-only"] }
    expect(remapImportedCategory("Other", "expense", "fixture-allowlist-only", options)).toBe(
      "Entertainment"
    )
    expect(remapImportedCategory("Other", "expense", "fixture-allowlist-only extra", options)).toBe(
      "Other"
    )
    expect(remapImportedCategory("Food", "expense", "fixture-allowlist-only", options)).toBe("Food")
  })

  it("lets a local denylist block an otherwise matching description", () => {
    expect(
      remapImportedCategory("Other", "expense", "fixture steam", {
        denylist: ["fixture steam"],
      })
    ).toBe("Other")
  })
})

describe("parseEntertainmentRemapFile", () => {
  it("reads Entertainment descriptions without copying unknown keys", () => {
    const parsed = parseEntertainmentRemapFile({
      Entertainment: {
        fromCategory: ["Other", "Others"],
        type: "expense",
        descriptions: ["fixture-allowlist-only", "  Fixture Token  "],
        excludeDescriptions: ["fixture-denied"],
      },
      ignored: { descriptions: ["should-not-copy"] },
    })
    expect(parsed.allowlist).toEqual(["fixture-allowlist-only", "  Fixture Token  "])
    expect(parsed.denylist).toEqual(["fixture-denied"])
  })

  it("returns empty lists for invalid payloads", () => {
    expect(parseEntertainmentRemapFile(null)).toEqual({ allowlist: [], denylist: [] })
    expect(parseEntertainmentRemapFile({})).toEqual({ allowlist: [], denylist: [] })
  })
})
