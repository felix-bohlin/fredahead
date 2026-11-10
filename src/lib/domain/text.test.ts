import { describe, expect, it } from "vite-plus/test"
import {
  cleanBody,
  MAX_MENTIONS,
  mentionQueryAt,
  suggestMentions,
  mentionsIn,
  mentionTargets,
  tokenize,
} from "./text.ts"

describe("tokenize", () => {
  it("keeps plain text as one token", () => {
    expect(tokenize("Grattis på födelsedagen!")).toEqual([
      { type: "text", text: "Grattis på födelsedagen!" },
    ])
  })

  it("turns newlines into breaks", () => {
    expect(tokenize("rad ett\nrad två")).toEqual([
      { type: "text", text: "rad ett" },
      { type: "break" },
      { type: "text", text: "rad två" },
    ])
  })

  it("links URLs and leaves sentence punctuation outside", () => {
    expect(
      tokenize("Kolla https://example.com/a?b=1, eller (https://x.se)."),
    ).toEqual([
      { type: "text", text: "Kolla " },
      {
        type: "link",
        href: "https://example.com/a?b=1",
        text: "https://example.com/a?b=1",
      },
      { type: "text", text: ", eller (" },
      { type: "link", href: "https://x.se", text: "https://x.se" },
      { type: "text", text: ")." },
    ])
  })

  it("never treats markup as markup", () => {
    const tokens = tokenize(
      '<img src=x onerror="alert(1)"> javascript:alert(1)',
    )
    expect(tokens).toEqual([
      {
        type: "text",
        text: '<img src=x onerror="alert(1)"> javascript:alert(1)',
      },
    ])
  })

  it("finds @mentions but not emails", () => {
    expect(tokenize("Hej @Anna_B och anna@example.com")).toEqual([
      { type: "text", text: "Hej " },
      { type: "mention", username: "anna_b", text: "@Anna_B" },
      { type: "text", text: " och anna@example.com" },
    ])
  })

  it("ignores @ handles that can't be usernames", () => {
    expect(tokenize("@ab @2cool")).toEqual([
      { type: "text", text: "@ab @2cool" },
    ])
  })
})

describe("mentionsIn", () => {
  it("lists unique lowercase usernames", () => {
    expect(mentionsIn("@anna @erik hej @ANNA")).toEqual(["anna", "erik"])
  })
})

describe("cleanBody", () => {
  it("trims, normalizes newlines and collapses blank runs", () => {
    expect(cleanBody("  hej\r\n\r\n\r\n\r\ndå  ", 100)).toBe("hej\n\ndå")
  })

  it("rejects empty and too long", () => {
    expect(cleanBody("   \n ", 100)).toBe(null)
    expect(cleanBody("x".repeat(101), 100)).toBe(null)
  })
})

describe("mentions to notify", () => {
  it("dedupes, skips the author and caps the list", () => {
    expect(
      mentionTargets("Hej @anna och @Erik, och @anna igen, från @me", "me"),
    ).toEqual(["anna", "erik"])
    const many = Array.from({ length: 15 }, (_, i) => `@user_${i}`).join(" ")
    expect(mentionTargets(many, "me")).toHaveLength(MAX_MENTIONS)
  })
})

describe("mentionQueryAt", () => {
  it("finds the @word under the cursor", () => {
    expect(mentionQueryAt("Hej @an", 7)).toEqual({ start: 4, query: "an" })
    expect(mentionQueryAt("@", 1)).toEqual({ start: 0, query: "" })
    expect(mentionQueryAt("Hej @Anna_B", 11)).toEqual({
      start: 4,
      query: "anna_b",
    })
  })

  it("ignores emails and finished words", () => {
    expect(mentionQueryAt("mejla a@b", 9)).toBeNull()
    expect(mentionQueryAt("Hej @anna ", 10)).toBeNull()
    expect(mentionQueryAt("Hej", 3)).toBeNull()
  })
})

describe("suggestMentions", () => {
  const people = [
    { username: "anna", displayName: "Anna Andersson" },
    { username: "bo", displayName: "Bo Ek" },
    { username: "ase", displayName: "Åse Öberg" },
    { username: "fredrik", displayName: "Fredrik Berg Anker" },
    { username: "xanna", displayName: "Xavier Nilsson" },
  ]
  const names = (query: string, limit?: number) =>
    suggestMentions(people, query, limit).map((p) => p.username)

  it("puts usernames first, then name words, then the rest", () => {
    expect(names("an")).toEqual(["anna", "fredrik", "xanna"])
  })

  it("ignores accents and case", () => {
    expect(names("ÖBE")).toEqual(["ase"])
    expect(names("ase")).toEqual(["ase"])
  })

  it("offers everyone (in Swedish order, Å last) for a bare @, up to the limit", () => {
    expect(names("", 3)).toEqual(["anna", "bo", "fredrik"])
    expect(names("").at(-1)).toBe("ase")
  })

  it("finds nobody for nonsense", () => {
    expect(names("zzz")).toEqual([])
  })
})
