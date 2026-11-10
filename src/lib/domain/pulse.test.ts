import { describe, expect, it } from "vite-plus/test"
import { hasNewActivity, nextPulseDelay } from "./pulse.ts"

describe("nextPulseDelay", () => {
  it("polls every 30 s, backing off to 1 and 2 minutes when nothing changes", () => {
    expect(nextPulseDelay({ unchanged: 0, serverMinMs: 0 })).toBe(30_000)
    expect(nextPulseDelay({ unchanged: 3, serverMinMs: 0 })).toBe(30_000)
    expect(nextPulseDelay({ unchanged: 4, serverMinMs: 0 })).toBe(60_000)
    expect(nextPulseDelay({ unchanged: 8, serverMinMs: 0 })).toBe(120_000)
    expect(nextPulseDelay({ unchanged: 500, serverMinMs: 0 })).toBe(120_000)
  })

  it("never goes below the server's minimum", () => {
    expect(nextPulseDelay({ unchanged: 0, serverMinMs: 90_000 })).toBe(90_000)
    expect(nextPulseDelay({ unchanged: 9, serverMinMs: 90_000 })).toBe(120_000)
  })
})

describe("hasNewActivity", () => {
  it("is true only when the feed head moved past what's shown", () => {
    expect(hasNewActivity(10, 9)).toBe(true)
    expect(hasNewActivity(9, 9)).toBe(false)
    expect(hasNewActivity(null, 9)).toBe(false)
    expect(hasNewActivity(10, null)).toBe(false)
  })
})
