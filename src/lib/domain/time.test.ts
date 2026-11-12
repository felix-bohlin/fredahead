import { describe, expect, it } from "vite-plus/test"
import { dayBucket, shortTime } from "./time.ts"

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

describe("dayBucket", () => {
  // 12 Nov 2026 09:00 in Stockholm.
  const now = Date.UTC(2026, 10, 12, 8, 0)

  it("sorts by Stockholm's calendar days", () => {
    expect(dayBucket(Date.UTC(2026, 10, 11, 23, 30), now)).toBe("today")
    expect(dayBucket(Date.UTC(2026, 10, 11, 22, 30), now)).toBe("yesterday")
    expect(dayBucket(Date.UTC(2026, 10, 10, 23, 30), now)).toBe("yesterday")
    expect(dayBucket(Date.UTC(2026, 10, 10, 22, 30), now)).toBe("earlier")
  })

  it("knows yesterday across a month and a clock change", () => {
    const first = Date.UTC(2026, 11, 1, 8, 0)
    expect(dayBucket(Date.UTC(2026, 10, 30, 12, 0), first)).toBe("yesterday")
    // Summer time ended on 25 Oct 2026: that day had 25 hours.
    const monday = Date.UTC(2026, 9, 26, 8, 0)
    expect(dayBucket(Date.UTC(2026, 9, 25, 0, 30), monday)).toBe("yesterday")
    expect(dayBucket(Date.UTC(2026, 9, 24, 21, 30), monday)).toBe("earlier")
  })
})
