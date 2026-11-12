/**
 * Housekeeping for the daily cron Worker (workers/cron): sweeps leftovers.
 * Everything takes its bindings as arguments, so the cron Worker and tests
 * share it. (Backups are a weekly SQL export from GitHub Actions now:
 * .github/workflows/backup.yml.)
 */
import { and, eq, inArray, isNotNull, lt, or, sql } from "drizzle-orm"
import type { Db } from "../db/client.ts"
import {
  appSettings,
  deviceLinks,
  photos,
  sessions,
  subjects,
  users,
} from "../db/schema.ts"
import { drainTrash } from "../media.ts"

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
/** Composer photos that were never posted. */
const UNATTACHED_TTL = DAY

export async function sweep(db: Db, media: R2Bucket, now: number) {
  // Unattached composer photos: deleting the subject cascades to the photo,
  // whose trigger queues its R2 objects.
  const stale = await db
    .select({ id: photos.id })
    .from(photos)
    .where(
      and(
        sql`${photos.state} = 'unattached'`,
        lt(photos.createdAt, now - UNATTACHED_TTL),
      ),
    )
  if (stale.length)
    await db.delete(subjects).where(
      inArray(
        subjects.id,
        stale.map((p) => p.id),
      ),
    )

  // Expired sessions and finished device links.
  await db.delete(sessions).where(lt(sessions.expiresAt, now))
  await db
    .delete(deviceLinks)
    .where(
      or(
        lt(deviceLinks.expiresAt, now - DAY),
        and(
          isNotNull(deviceLinks.consumedAt),
          lt(deviceLinks.consumedAt, now - DAY),
        ),
      ),
    )

  // R2 leftovers from deleted photos and replaced avatars.
  let drained = 0
  for (let round = 0; round < 10; round++) {
    const n = await drainTrash(db, media, 100)
    drained += n
    if (n < 100) break
  }
  return { unattachedPhotos: stale.length, r2Deleted: drained }
}

/** Objects checked per night: R2 lists up to 1000, D1 binds up to 100 values per query. */
const RECONCILE_PAGE = 500
const IN_CHUNK = 90
const RECONCILE_CURSOR = "media_reconcile_cursor"
const MEDIA_KEY = /^(p|a)\/([^/]+)\/[ft]$/

/**
 * Finds R2 objects no row points at (an upload whose D1 write never
 * happened) and deletes them, so they don't sit on the storage bill. One page
 * of the bucket per night, resuming where the last night stopped, so the
 * cron stays well inside the free plan's CPU time. Objects younger than a
 * day are left alone: their upload may still be finishing.
 */
export async function reconcileMedia(db: Db, media: R2Bucket, now: number) {
  const [saved] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, RECONCILE_CURSOR))
  // null after a full pass: start over from the top.
  const cursor =
    (saved?.value as { cursor?: string | null } | undefined)?.cursor ??
    undefined
  const listed = await media.list({ limit: RECONCILE_PAGE, cursor })

  const candidates = new Map<string, { kind: string; key: string }>()
  for (const object of listed.objects) {
    const match = MEDIA_KEY.exec(object.key)
    if (match && now - object.uploaded.getTime() > DAY)
      candidates.set(object.key, { kind: match[1], key: match[2] })
  }
  const keysOf = (kind: string) => [
    ...new Set(
      [...candidates.values()].filter((c) => c.kind === kind).map((c) => c.key),
    ),
  ]
  const known = new Set<string>()
  const photoKeys = keysOf("p")
  for (let i = 0; i < photoKeys.length; i += IN_CHUNK) {
    const rows = await db
      .select({ key: photos.key })
      .from(photos)
      .where(inArray(photos.key, photoKeys.slice(i, i + IN_CHUNK)))
    for (const row of rows) known.add(`p/${row.key}`)
  }
  const avatarKeys = keysOf("a")
  for (let i = 0; i < avatarKeys.length; i += IN_CHUNK) {
    const rows = await db
      .select({ key: users.avatarKey })
      .from(users)
      .where(inArray(users.avatarKey, avatarKeys.slice(i, i + IN_CHUNK)))
    for (const row of rows) known.add(`a/${row.key}`)
  }
  const orphans = [...candidates]
    .filter(([, c]) => !known.has(`${c.kind}/${c.key}`))
    .map(([objectKey]) => objectKey)
  if (orphans.length) await media.delete(orphans)

  const next = listed.truncated ? listed.cursor : null
  await db
    .insert(appSettings)
    .values({ key: RECONCILE_CURSOR, value: { cursor: next } })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value: { cursor: next } },
    })
  return { checked: listed.objects.length, orphansDeleted: orphans.length }
}

const MOVE_CURSOR = "media_move_cursor"
const MOVE_PAGE = 100

/**
 * Copies one page of the old media bucket into the new one (the move to
 * Western Europe, Nov 2026), skipping what's already there: reads copy
 * what members look at, and this catches the rest, a page a night. Reports
 * done once a pass is through; then the old bucket can go (runbook).
 */
export async function moveMedia(db: Db, from: R2Bucket, to: R2Bucket) {
  const [saved] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, MOVE_CURSOR))
  const state = (saved?.value ?? {}) as { cursor?: string; done?: boolean }
  if (state.done) return { checked: 0, copied: 0, done: true }

  const listed = await from.list({ limit: MOVE_PAGE, cursor: state.cursor })
  let copied = 0
  for (const listedObject of listed.objects) {
    if (await to.head(listedObject.key)) continue
    const object = await from.get(listedObject.key)
    if (!object) continue
    await to.put(listedObject.key, await object.arrayBuffer(), {
      httpMetadata: object.httpMetadata,
    })
    copied++
  }
  const next = listed.truncated
    ? { cursor: listed.cursor, done: false }
    : { done: true }
  await db
    .insert(appSettings)
    .values({ key: MOVE_CURSOR, value: next })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: next } })
  return { checked: listed.objects.length, copied, done: next.done }
}
