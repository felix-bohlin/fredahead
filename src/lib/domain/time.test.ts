import { describe, expect, it } from "vite-plus/test"
import { shortTime } from "./time.ts"

describe("shortTime", () => {
  // 10 Nov 2026 13:05 UTC is 14:05 in Stockholm.
  const at = Date.UTC(2026, 10, 10, 13, 5)

  it("is just the time today (Stockholm time)", () => {
    expect(shortTime(at, at + 60_000, "sv")).toBe("14:05")
  })

  it("adds the date on other days", () => {
    const later = Date.UTC(2026, 10, 12, 9, 0)
    expect(shortTime(at, later, "sv")).toMatch(/^10 nov\.? 14:05$/)
    expect(shortTime(at, later, "en")).toMatch(/^10 Nov,? 14:05$/)
  })

  it("follows Stockholm's midnight, not UTC's", () => {
    // 23:30 UTC on 10 Nov is 00:30 on 11 Nov in Stockholm.
    const late = Date.UTC(2026, 10, 10, 23, 30)
    const morning = Date.UTC(2026, 10, 11, 8, 0)
    expect(shortTime(late, morning, "sv")).toBe("00:30")
  })
})
