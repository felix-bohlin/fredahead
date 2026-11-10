/**
 * The visitor log: the last few members who looked at a profile, visible to
 * everyone (the plan's choice). One row per visitor and profile; a repeat
 * visit moves it up, at most once per VISIT_THROTTLE (D1 writes are the
 * scarce thing). The first visit counts toward the profile's unique
 * visitors (a trigger on insert).
 */
import { and, desc, eq, ne, sql } from "drizzle-orm"
import { MINUTE } from "#lib/domain/time.ts"
import type { Db } from "../db/client.ts"
import { profileVisits, users } from "../db/schema.ts"

export const VISITOR_LOG_SIZE = 10
export const VISIT_THROTTLE = 15 * MINUTE

/** Your own visits don't count, and only active members leave a trace. */
export async function recordVisit(
  db: Db,
  input: { profileId: number; visitorId: number; now: number },
) {
  const { profileId, visitorId, now } = input
  if (profileId === visitorId) return
  await db
    .insert(profileVisits)
    .values({ profileId, visitorId, visitedAt: now })
    .onConflictDoUpdate({
      target: [profileVisits.profileId, profileVisits.visitorId],
      set: { visitedAt: now },
      setWhere: sql`${profileVisits.visitedAt} < ${now - VISIT_THROTTLE}`,
    })
}

export async function recentVisitors(db: Db, profileId: number) {
  return db
    .select({
      username: users.username,
      displayName: users.displayName,
      avatarKey: users.avatarKey,
      visitedAt: profileVisits.visitedAt,
    })
    .from(profileVisits)
    .innerJoin(users, eq(users.id, profileVisits.visitorId))
    .where(
      and(eq(profileVisits.profileId, profileId), ne(users.status, "deleted")),
    )
    .orderBy(desc(profileVisits.visitedAt))
    .limit(VISITOR_LOG_SIZE)
}
