import { describe, expect, it } from "vite-plus/test"
import { MOOD_IDS, moodEmoji, parseMood } from "./moods.ts"

describe("moods", () => {
  it("accept only moods from the list", () => {
    expect(parseMood("bakis")).toBe("bakis")
    expect(parseMood("")).toBeNull()
    expect(parseMood("toString")).toBeNull()
    expect(parseMood("<script>")).toBeNull()
    expect(parseMood(null)).toBeNull()
  })

  it("every mood has an emoji", () => {
    expect(MOOD_IDS.length).toBe(12)
    for (const mood of MOOD_IDS) expect(moodEmoji(mood)).toBeTruthy()
    expect(moodEmoji(null)).toBeNull()
  })
})
