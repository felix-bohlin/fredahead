/**
 * Housekeeping for the daily cron Worker (workers/cron): sweeps leftovers
 * and, once a week, writes a full logical backup of D1 to R2. Everything
 * takes its bindings as arguments, so the cron Worker and tests share it.
 */
import { and, inArray, isNotNull, lt, or, sql } from "drizzle-orm"
import type { Db } from "../db/client.ts"
import { deviceLinks, photos, sessions, subjects } from "../db/schema.ts"
import { drainTrash } from "../media.ts"

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
/** Composer photos that were never posted. */
const UNATTACHED_TTL = DAY
/** Backups older than this are deleted. */
export const BACKUP_KEEP_DAYS = 90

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

/**
 * Every table as JSON to `d1/<date>.json`. Small data (about 50 people), so a
 * logical dump fits the cron budget; it isn't gzipped to spare CPU (Workers
 * free gives a cron run 10 ms; R2's 10 GB is plenty). D1 Time Travel covers
 * point-in-time restores on top. Old backups are pruned.
 */
export async function backup(d1: D1Database, bucket: R2Bucket, now: number) {
  const { results: tables } = await d1
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table'
       AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name`,
    )
    .all<{ name: string }>()
  const dump: Record<string, unknown[]> = {}
  for (const { name } of tables) {
    const { results } = await d1
      .prepare(`SELECT * FROM "${name.replaceAll('"', '""')}"`)
      .all()
    dump[name] = results
  }
  const json = JSON.stringify({
    version: 1,
    createdAt: new Date(now).toISOString(),
    tables: dump,
  })
  const key = `d1/${new Date(now).toISOString().slice(0, 10)}.json`
  await bucket.put(key, json, {
    httpMetadata: { contentType: "application/json" },
  })

  // Prune old ones.
  const cutoff = now - BACKUP_KEEP_DAYS * DAY
  const old: string[] = []
  let cursor: string | undefined
  do {
    const page = await bucket.list({ prefix: "d1/", cursor })
    for (const object of page.objects)
      if (object.uploaded.getTime() < cutoff) old.push(object.key)
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  if (old.length) await bucket.delete(old)
  return { key, tables: tables.length, bytes: json.length, pruned: old.length }
}
