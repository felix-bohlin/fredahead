import { describe, expect, it } from "vite-plus/test"
import { possessive } from "./names.ts"

describe("possessive", () => {
  it("adds a Swedish genitive s except after s, x and z", () => {
    expect(possessive("Anna", "sv")).toBe("Annas")
    expect(possessive("Fredrik Berg Anker", "sv")).toBe(
      "Fredrik Berg Ankers",
    )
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
