import { describe, expect, it } from "vite-plus/test"
import { relativeTime } from "./relative-time.ts"
import { DAY, HOUR, MINUTE } from "./time.ts"

const now = Date.UTC(2026, 11, 3, 12)

describe("relativeTime", () => {
  it("speaks Swedish and English", () => {
    expect(relativeTime(now - 10_000, now, "sv")).toBe("nu")
    // ICU wording varies a little between runtimes ("sen"/"sedan").
    expect(relativeTime(now - 5 * MINUTE, now, "sv")).toMatch(/^för 5 min/)
    expect(relativeTime(now - 3 * HOUR, now, "en")).toBe("3 hr ago")
    expect(relativeTime(now - DAY, now, "sv")).toBe("i går")
  })

  it("shows a date after a week", () => {
    expect(relativeTime(now - 10 * DAY, now, "sv")).toBe("23 nov.")
    expect(relativeTime(Date.UTC(2025, 5, 1), now, "en")).toBe("1 Jun 2025")
  })
})
