/**
 * Usernames are the profile URL (/u/<username>): lowercase ASCII, so they're
 * unique without collation tricks and readable when shared in a chat.
 */

export const USERNAME_PATTERN = /^[a-z][a-z0-9_]{2,19}$/

/** Path segments and words that must never be someone's profile name. */
const RESERVED = new Set([
  "admin",
  "albums",
  "api",
  "approve",
  "claim",
  "dev",
  "fredahead",
  "invite",
  "invites",
  "leaderboard",
  "link",
  "login",
  "logout",
  "me",
  "media",
  "members",
  "messages",
  "notifications",
  "photos",
  "reveal",
  "root",
  "settings",
  "system",
  "welcome",
])

export type UsernameProblem = "format" | "reserved"

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase()
}

export function usernameProblem(username: string): UsernameProblem | null {
  if (!USERNAME_PATTERN.test(username)) return "format"
  if (RESERVED.has(username)) return "reserved"
  return null
}

/** A starting suggestion from a display name: "Åsa Öberg" → "asa_oberg". */
export function suggestUsername(displayName: string): string {
  const ascii = displayName
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
  const base = /^[a-z]/.test(ascii) ? ascii : `u_${ascii}`
  return base.slice(0, 20).replace(/_+$/, "").padEnd(3, "_")
}

// oxlint-disable-next-line no-control-regex -- rejecting control characters is the point
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/

/** Display names: 1 to 40 visible characters, no control characters. */
export function normalizeDisplayName(input: string): string | null {
  const name = input.normalize("NFC").replace(/\s+/g, " ").trim()
  if (name.length < 1 || name.length > 40 || CONTROL_CHARS.test(name)) {
    return null
  }
  return name
}
