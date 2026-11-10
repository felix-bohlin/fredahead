import { describe, expect, it } from "vite-plus/test"
import {
  SESSION_TTL_MS,
  sessionCookie,
  sessionExpiry,
  sessionState,
} from "./sessions.ts"
import { DAY } from "./time.ts"

describe("sessions", () => {
  const now = Date.UTC(2026, 10, 22)

  it("lasts a year", () => {
    expect(sessionExpiry(now) - now).toBe(365 * DAY)
  })

  it("refreshes only after a month of use", () => {
    const expiresAt = sessionExpiry(now)
    expect(sessionState(expiresAt, now)).toBe("valid")
    expect(sessionState(expiresAt, now + 29 * DAY)).toBe("valid")
    expect(sessionState(expiresAt, now + 31 * DAY)).toBe("refresh")
    expect(sessionState(expiresAt, expiresAt - 1)).toBe("refresh")
    expect(sessionState(expiresAt, expiresAt)).toBe("expired")
  })

  it("uses a host-only __Host- cookie on https", () => {
    const secure = sessionCookie(true)
    expect(secure.name).toBe("__Host-fh_s")
    expect(secure.options).toMatchObject({
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: SESSION_TTL_MS / 1000,
    })
    expect("domain" in secure.options).toBe(false)
  })

  it("drops the prefix on plain http (local dev)", () => {
    const local = sessionCookie(false)
    expect(local.name).toBe("fh_s")
    expect(local.options.secure).toBe(false)
  })
})
