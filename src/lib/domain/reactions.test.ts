import { describe, expect, it } from "vite-plus/test"
import { isReactionId, REACTION_IDS, REACTIONS } from "./reactions.ts"

describe("reactions", () => {
  it("has the ten agreed reactions, like first", () => {
    expect(REACTION_IDS).toEqual([
      "like",
      "heart",
      "joy",
      "wow",
      "sad",
      "tada",
      "cake",
      "fire",
      "peach",
      "eggplant",
    ])
    expect(REACTIONS[0].glyph).toBe("👍")
  })

  it("ids are safe to inline in SQL", () => {
    for (const id of REACTION_IDS) expect(id).toMatch(/^[a-z]+$/)
  })

  it("validates ids", () => {
    expect(isReactionId("peach")).toBe(true)
    expect(isReactionId("poop")).toBe(false)
    expect(isReactionId(undefined)).toBe(false)
  })
})
