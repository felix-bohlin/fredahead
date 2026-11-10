/**
 * "Log in with your phone": a computer without a passkey shows a short code
 * and a QR; a phone that's already logged in approves it; the computer then
 * gets a session. Pure rules here; storage in server/services/device-link.ts.
 *
 * Security: the code alone grants nothing. The session goes only to the
 * browser that holds the poll secret (an httpOnly cookie set when the code
 * was made), after an explicit approval from a logged-in member, within 5
 * minutes, once.
 */
import { MINUTE } from "./time.ts"

/** No 0/O, 1/I/L or U/V lookalikes: easy to read aloud and type. */
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTWXYZ"
export const CODE_LENGTH = 6
export const DEVICE_LINK_TTL_MS = 5 * MINUTE
/** How often the computer asks whether it's been approved. */
export const DEVICE_LINK_POLL_MS = 2_500
/** At most this many open codes per network in DEVICE_LINK_RATE_WINDOW_MS. */
export const DEVICE_LINK_RATE_LIMIT = 5
export const DEVICE_LINK_RATE_WINDOW_MS = 10 * MINUTE

export function newCode(random: () => number = Math.random): string {
  let code = ""
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]
  }
  return code
}

/** "K7P3QX" → "K7P-3QX" */
export function formatCode(code: string): string {
  return `${code.slice(0, 3)}-${code.slice(3)}`
}

/** What someone typed ("k7p 3qx", "K7P-3QX") → "K7P3QX", or null if it can't be a code. */
export function normalizeCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "")
  if (code.length !== CODE_LENGTH) return null
  for (const char of code) if (!CODE_ALPHABET.includes(char)) return null
  return code
}

export type DeviceLinkStatus =
  | "pending"
  | "approved"
  | "denied"
  | "consumed"
  | "expired"

/** Pending and approved links both stop working at expiresAt. */
export function deviceLinkStatus(
  link: {
    status: "pending" | "approved" | "denied" | "consumed"
    expiresAt: number
  },
  now: number,
): DeviceLinkStatus {
  if (link.status === "denied" || link.status === "consumed") return link.status
  return link.expiresAt <= now ? "expired" : link.status
}
