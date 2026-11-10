import { DAY, HOUR } from "./time.ts"

/** Invites work once, for two weeks. */
export const INVITE_TTL_MS = 14 * DAY
/** Admin-made login links (lost phone, new computer) work once, for a day. */
export const ADMIN_LINK_TTL_MS = 24 * HOUR

export type OneTimeStatus = "ok" | "used" | "expired" | "unknown"

/**
 * Whether a one-time link (invite, admin login link) can still be used.
 * `null` means no row matched the token's hash.
 */
export function oneTimeStatus(
  record: { usedAt: number | null; expiresAt: number } | null,
  now: number,
): OneTimeStatus {
  if (!record) return "unknown"
  if (record.usedAt !== null) return "used"
  if (record.expiresAt <= now) return "expired"
  return "ok"
}
