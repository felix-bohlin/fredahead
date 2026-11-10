/**
 * The shoutbox: one global stream of short lines, newest at the bottom.
 * Everyone sees the latest SHOUT_WINDOW; older shouts stay in the database
 * (they count for points) but aren't shown.
 */

export const SHOUT_MAX = 300
export const SHOUT_WINDOW = 200
/** While the shoutbox is open it refreshes this often (the pulse is slower). */
export const SHOUT_POLL_MS = 12_000
/** One shout per person per this long, so a stuck Enter key can't flood it. */
export const SHOUT_COOLDOWN_MS = 1_500

export type ShoutView = {
  id: number
  body: string
  createdAt: number
  author: {
    username: string
    displayName: string
    status: "placeholder" | "active" | "deleted"
    avatarKey: string | null
  }
}

/** One line: newlines and runs of spaces become single spaces. */
export function checkShout(
  input: string,
): { ok: true; body: string } | { ok: false; problem: "empty" | "too_long" } {
  const body = input.replace(/\s+/g, " ").trim()
  if (!body) return { ok: false, problem: "empty" }
  if (body.length > SHOUT_MAX) return { ok: false, problem: "too_long" }
  return { ok: true, body }
}

/** Is a new shout too soon after this person's last one? */
export function tooSoon(lastShoutAt: number | null, now: number): boolean {
  return lastShoutAt !== null && now - lastShoutAt < SHOUT_COOLDOWN_MS
}

/** Did something arrive after what this viewer saw last time? */
export function hasNewShouts(
  head: number | null,
  lastSeen: number | null,
): boolean {
  return head !== null && head > (lastSeen ?? 0)
}
