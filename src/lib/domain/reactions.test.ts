import { describe, expect, it } from "vite-plus/test"
import {
  isReactionId,
  parseReactionChoice,
  REACTION_IDS,
  REACTIONS,
  reactionChoice,
  reactionPills,
} from "./reactions.ts"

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

describe("reaction pills and choices", () => {
  it("lists counted reactions in catalog order and marks your own", () => {
    const pills = reactionPills({ cake: 2, like: 1, heart: 0 }, ["cake"], "sv")
    expect(pills.map((p) => [p.id, p.count, p.mine])).toEqual([
      ["like", 1, false],
      ["cake", 2, true],
    ])
    expect(pills[1]).toMatchObject({ glyph: "🎂", name: "Tårta" })
    expect(reactionPills(null, [], "en")).toEqual([])
  })

  it("round-trips add/remove choices and rejects anything else", () => {
    expect(reactionChoice("fire", false)).toBe("fire:add")
    expect(reactionChoice("fire", true)).toBe("fire:remove")
    expect(parseReactionChoice("fire:add")).toEqual({ emoji: "fire", on: true })
    expect(parseReactionChoice("peach:remove")).toEqual({
      emoji: "peach",
      on: false,
    })
    expect(parseReactionChoice("poop:add")).toBeNull()
    expect(parseReactionChoice("like:toggle")).toBeNull()
    expect(parseReactionChoice(null)).toBeNull()
  })
})
