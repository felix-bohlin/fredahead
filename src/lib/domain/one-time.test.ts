import { describe, expect, it } from "vite-plus/test"
import { INVITE_TTL_MS, oneTimeStatus } from "./one-time.ts"

describe("oneTimeStatus", () => {
  const now = 1_000_000
  const fresh = { usedAt: null, expiresAt: now + INVITE_TTL_MS }

  it("is ok until used or expired", () => {
    expect(oneTimeStatus(fresh, now)).toBe("ok")
    expect(oneTimeStatus(fresh, now + INVITE_TTL_MS - 1)).toBe("ok")
  })

  it("expires exactly at expiresAt", () => {
    expect(oneTimeStatus(fresh, now + INVITE_TTL_MS)).toBe("expired")
  })

  it("reports used before expired", () => {
    expect(oneTimeStatus({ usedAt: now, expiresAt: now - 1 }, now)).toBe("used")
  })

  it("reports unknown tokens", () => {
    expect(oneTimeStatus(null, now)).toBe("unknown")
  })
})
