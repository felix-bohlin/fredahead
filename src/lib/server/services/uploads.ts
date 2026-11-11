/**
 * Upload usage for the free-plan limits (domain/limits.ts). The counters are
 * kept by triggers on photos and users.avatar_key; this only reads them, in
 * one statement (the site total sums one row per member).
 */
import { eq, sql } from "drizzle-orm"
import type { UploadUsage } from "#lib/domain/limits.ts"
import type { Db } from "../db/client.ts"
import { userStats } from "../db/schema.ts"

export async function uploadUsage(
  db: Db,
  userId: number,
): Promise<UploadUsage> {
  const [row] = await db
    .select({
      memberBytes: userStats.photoBytes,
      uploadDay: userStats.uploadDay,
      uploadsToday: userStats.uploadsToday,
      siteBytes: sql<number>`(SELECT coalesce(sum(photo_bytes), 0) FROM user_stats)`,
    })
    .from(userStats)
    .where(eq(userStats.userId, userId))
  return row ?? { memberBytes: 0, uploadDay: 0, uploadsToday: 0, siteBytes: 0 }
}
