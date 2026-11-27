import { describe, expect, it } from "vite-plus/test"
import { firstName, initials, possessive } from "./names.ts"

describe("possessive", () => {
  it("adds a Swedish genitive s except after s, x and z", () => {
    expect(possessive("Anna", "sv")).toBe("Annas")
    expect(possessive("Viktor Holm Andrén", "sv")).toBe("Viktor Holm Andréns")
    expect(possessive("Lars", "sv")).toBe("Lars")
    expect(possessive("Felix", "sv")).toBe("Felix")
    expect(possessive("Liz", "sv")).toBe("Liz")
  })

  it("uses 's in English, and only an apostrophe after s", () => {
    expect(possessive("Anna", "en")).toBe("Anna's")
    expect(possessive("James", "en")).toBe("James'")
    expect(possessive("Felix ", "en")).toBe("Felix's")
  })
})

describe("initials", () => {
  it("takes the first letter of the first two words", () => {
    expect(initials("Anna Andersson")).toBe("AA")
    expect(initials("Viktor Holm Andrén")).toBe("VH")
    expect(initials("kim")).toBe("K")
    expect(initials("  Åsa   Öberg ")).toBe("ÅÖ")
  })

  it("never cuts an emoji or a decomposed letter in half", () => {
    expect(initials("Fredagsgänget 🍕")).toBe("F")
    expect(initials("🍕 Gänget")).toBe("G")
    expect(initials("🍕🎉")).toBe("🍕")
    expect(initials("A\u030asa Berg")).toBe("ÅB")
  })

  it("is empty for an empty name", () => {
    expect(initials("")).toBe("")
    expect(initials("   ")).toBe("")
  })
})

describe("firstName", () => {
  it("keeps only the first word", () => {
    expect(firstName("Viktor Holm Andrén")).toBe("Viktor")
    expect(firstName("  Anna ")).toBe("Anna")
    expect(firstName("")).toBe("")
  })
})
