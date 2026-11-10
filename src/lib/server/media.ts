/**
 * R2 side of images. Keys are random and never reused, so everything is
 * cached forever (privately: media is members-only).
 */
import { asc, inArray } from "drizzle-orm"
import type { Db } from "./db/client.ts"
import { r2Trash } from "./db/schema.ts"

export const MEDIA_CACHE_CONTROL = "private, max-age=31536000, immutable"

export async function putImagePair(
  bucket: R2Bucket,
  keys: { full: string; thumb: string },
  full: { body: Blob; type: string },
  thumb: { body: Blob; type: string },
) {
  const put = (key: string, file: { body: Blob; type: string }) =>
    bucket.put(key, file.body, {
      httpMetadata: {
        contentType: file.type,
        cacheControl: MEDIA_CACHE_CONTROL,
      },
    })
  await Promise.all([put(keys.full, full), put(keys.thumb, thumb)])
}

export async function deleteObjects(bucket: R2Bucket, keys: string[]) {
  if (keys.length) await bucket.delete(keys)
}

/**
 * Deletes objects that triggers queued in r2_trash (deleted photos, replaced
 * avatars). Called right after deletes; the cron Worker sweeps leftovers.
 */
export async function drainTrash(db: Db, bucket: R2Bucket, limit = 50) {
  const rows = await db
    .select({ key: r2Trash.key })
    .from(r2Trash)
    .orderBy(asc(r2Trash.createdAt))
    .limit(limit)
  const keys = rows.map((row) => row.key)
  if (!keys.length) return 0
  await bucket.delete(keys)
  await db.delete(r2Trash).where(inArray(r2Trash.key, keys))
  return keys.length
}
