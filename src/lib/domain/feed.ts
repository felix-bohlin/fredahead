/**
 * Home feed rules. Everything on the feed is a row in `activities`: your own
 * timeline posts are `post` rows (feed class "post"); wall posts, photos,
 * new members and the rest are compact events.
 */
import { cleanBody } from "./text.ts"

export const FEED_PAGE = 16
export const POST_MAX = 2000
export const MAX_POST_PHOTOS = 6

export const FEED_TABS = ["all", "posts", "events"] as const
export type FeedTab = (typeof FEED_TABS)[number]

export function parseTab(raw: string | null): FeedTab {
  return FEED_TABS.includes(raw as FeedTab) ? (raw as FeedTab) : "all"
}

/** Which feed classes a tab shows; null means both. */
export function feedClassFor(tab: FeedTab): "post" | "event" | null {
  if (tab === "posts") return "post"
  if (tab === "events") return "event"
  return null
}

/**
 * With JavaScript, "show older" grows the newest page instead of moving to
 * the next one: `?pages=3` is the newest 48 items. Kept in the URL so a
 * refresh, Back, or a reaction's reload keeps what was loaded. Capped, so a
 * long scroll can't turn one page view into thousands of reads; after that,
 * plain `?before=` pages take over.
 */
export const FEED_MAX_PAGES = 10

export function parsePages(raw: string | null): number {
  if (!raw || !/^\d{1,2}$/.test(raw)) return 1
  return Math.min(Math.max(Number(raw), 1), FEED_MAX_PAGES)
}

/** A `before` cursor: an activity id, or undefined for the newest page. */
export function parseCursor(raw: string | null): number | undefined {
  if (!raw || !/^\d{1,19}$/.test(raw)) return undefined
  const value = Number(raw)
  return Number.isSafeInteger(value) && value > 0 ? value : undefined
}

/** Photo ids stored in an activity's JSON data (photos events). */
export function photoIdsOf(data: unknown): number[] {
  const ids = (data as { photoIds?: unknown } | null)?.photoIds
  if (!Array.isArray(ids)) return []
  return ids.filter((id): id is number => Number.isSafeInteger(id) && id > 0)
}

export function photoCountOf(data: unknown): number {
  const count = (data as { count?: unknown } | null)?.count
  return Number.isSafeInteger(count) && (count as number) > 0
    ? (count as number)
    : photoIdsOf(data).length
}

export type PostProblem = "empty" | "too_long" | "too_many_photos"

/**
 * A timeline post needs words or at least one photo. Photo ids are
 * de-duplicated in order.
 */
export function checkPost(input: {
  body: string
  photoIds: number[]
}):
  | { ok: true; body: string; photoIds: number[] }
  | { ok: false; problem: PostProblem } {
  const photoIds = [...new Set(input.photoIds)].filter(
    (id) => Number.isSafeInteger(id) && id > 0,
  )
  if (photoIds.length > MAX_POST_PHOTOS)
    return { ok: false, problem: "too_many_photos" }
  const trimmed = input.body.trim()
  if (!trimmed) {
    return photoIds.length
      ? { ok: true, body: "", photoIds }
      : { ok: false, problem: "empty" }
  }
  const body = cleanBody(input.body, POST_MAX)
  if (body === null) return { ok: false, problem: "too_long" }
  return { ok: true, body, photoIds }
}

/** Parses the composer's comma-separated photo ids. */
export function parsePhotoIds(raw: string | null): number[] {
  if (!raw) return []
  return raw
    .split(",")
    .map((part) => parseCursor(part.trim()))
    .filter((id): id is number => id !== undefined)
}
