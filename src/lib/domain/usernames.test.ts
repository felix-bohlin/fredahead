import { describe, expect, it } from "vite-plus/test"
import {
  normalizeDisplayName,
  normalizeUsername,
  suggestUsername,
  usernameProblem,
} from "./usernames.ts"

describe("usernames", () => {
  it.each(["anna", "erik_2", "a12", "abcdefghij0123456789"])(
    "accepts %s",
    (u) => {
      expect(usernameProblem(u)).toBe(null)
    },
  )

  it.each([
    "",
    "ab",
    "2anna",
    "_anna",
    "Anna",
    "anna-b",
    "åsa",
    "a".repeat(21),
  ])("rejects the format of %j", (u) => {
    expect(usernameProblem(u)).toBe("format")
  })

  it.each(["admin", "login", "settings", "fredahead"])("reserves %s", (u) => {
    expect(usernameProblem(u)).toBe("reserved")
  })

  it("normalizes case and whitespace", () => {
    expect(normalizeUsername("  Anna_B ")).toBe("anna_b")
  })

  it.each([
    ["Åsa Öberg", "asa_oberg"],
    ["Erik", "erik"],
    ["Jo", "jo_"],
    ["Lisa-Marie Svensson-Andersson", "lisa_marie_svensson"],
    ["99 Problems", "u_99_problems"],
    ["😀", "u__"],
  ])("suggests %s → %s", (name, expected) => {
    const suggestion = suggestUsername(name)
    expect(suggestion).toBe(expected)
  })

  it("display names are trimmed, collapsed and bounded", () => {
    expect(normalizeDisplayName("  Åsa   Öberg ")).toBe("Åsa Öberg")
    expect(normalizeDisplayName("")).toBe(null)
    expect(normalizeDisplayName("x".repeat(41))).toBe(null)
    expect(normalizeDisplayName("bad\u0007name")).toBe(null)
  })
})
