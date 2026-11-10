import { describe, expect, it } from "vite-plus/test"
import { cleanBody, mentionsIn, tokenize } from "./text.ts"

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
