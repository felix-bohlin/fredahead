import { DAY } from "./time.ts"

/** How a session was started; kept for the "your sessions" settings list. */
export type SessionVia =
  | "passkey"
  | "invite"
  | "claim"
  | "device_link"
  | "admin_link"

/** Sessions last a year and roll forward while the person keeps visiting. */
export const SESSION_TTL_MS = 365 * DAY

/**
 * Extend only once fewer than 335 days remain, so an active session costs at
 * most one D1 write a month instead of one per request.
 */
export const SESSION_REFRESH_BELOW_MS = 335 * DAY

export function sessionExpiry(now: number): number {
  return now + SESSION_TTL_MS
}

export function sessionState(
  expiresAt: number,
  now: number,
): "expired" | "refresh" | "valid" {
  if (expiresAt <= now) return "expired"
  if (expiresAt - now < SESSION_REFRESH_BELOW_MS) return "refresh"
  return "valid"
}

/**
 * The session cookie. On HTTPS it gets the `__Host-` prefix: host-only, so
 * pr-<n>.fredahead.party previews can never read production's cookie.
 */
export function sessionCookie(secure: boolean) {
  return {
    name: secure ? "__Host-fh_s" : "fh_s",
    options: {
      path: "/",
      httpOnly: true,
      secure,
      sameSite: "lax" as const,
      maxAge: SESSION_TTL_MS / 1000,
    },
  }
}
