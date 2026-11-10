/**
 * Housekeeping for the daily cron Worker (workers/cron): sweeps leftovers.
 * Everything takes its bindings as arguments, so the cron Worker and tests
 * share it. (Backups are a weekly SQL export from GitHub Actions now:
 * .github/workflows/backup.yml.)
 */
import { and, inArray, isNotNull, lt, or, sql } from "drizzle-orm"
import type { Db } from "../db/client.ts"
import { deviceLinks, photos, sessions, subjects } from "../db/schema.ts"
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
