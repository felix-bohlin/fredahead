/**
 * Limits that keep Fredahead on Cloudflare's free plan (user's rule: the
 * domain is the only bill). Workers and D1 simply stop at their free limits,
 * but R2 bills for anything over 10 GB stored or 1M writes a month, so
 * uploads are capped here, below that, with room for avatars, previews and
 * backups in the same account.
 */

import { DAY } from "./time.ts"

/** Photos stored across the whole site. Avatars aren't counted (one each). */
export const SITE_MAX_BYTES = 8_000_000_000
/** Photos stored per member (admins are exempt). */
export const MEMBER_MAX_BYTES = 1_000_000_000
/** Uploads (photos and avatars) per member per UTC day (admins are exempt). */
export const MEMBER_UPLOADS_PER_DAY = 200

/** Invites a member may have in use (pending or accepted) until an admin approves more. */
export const DEFAULT_INVITE_LIMIT = 10
/** How many more invites one admin approval gives. */
export const INVITE_GRANT = 10

/** The UTC day number the upload counter in user_stats is kept per (triggers use the same). */
export const uploadDay = (now: number) => Math.floor(now / DAY)

export interface UploadUsage {
  /** Bytes of photos this member has stored. */
  memberBytes: number
  /** user_stats.upload_day / uploads_today: the counter and the day it counts. */
  uploadDay: number
  uploadsToday: number
  /** Bytes of photos stored across the site. */
  siteBytes: number
}

export type UploadLimitProblem = "site_full" | "member_full" | "daily_limit"

export function checkUploadLimits(input: {
  kind: "photo" | "avatar"
  isAdmin: boolean
  /** Size of the upload (full + thumbnail). */
  bytes: number
  usage: UploadUsage
  now: number
}): { ok: true } | { ok: false; problem: UploadLimitProblem } {
  const { usage } = input
  const today =
    usage.uploadDay === uploadDay(input.now) ? usage.uploadsToday : 0
  if (!input.isAdmin && today >= MEMBER_UPLOADS_PER_DAY)
    return { ok: false, problem: "daily_limit" }
  // An avatar replaces the old one, so it never grows storage for long.
  if (input.kind === "avatar") return { ok: true }
  if (usage.siteBytes + input.bytes > SITE_MAX_BYTES)
    return { ok: false, problem: "site_full" }
  if (!input.isAdmin && usage.memberBytes + input.bytes > MEMBER_MAX_BYTES)
    return { ok: false, problem: "member_full" }
  return { ok: true }
}

/** The member's invite allowance: users.invite_limit, or the default. */
export const inviteLimit = (stored: number | null) =>
  stored ?? DEFAULT_INVITE_LIMIT

export function invitesLeft(input: {
  isAdmin: boolean
  /** Invites pending or accepted (revoked and expired ones don't count). */
  inUse: number
  limit: number | null
}): number {
  if (input.isAdmin) return Number.POSITIVE_INFINITY
  return Math.max(inviteLimit(input.limit) - input.inUse, 0)
}
