/**
 * Points, levels and level-ups (rules in domain/points.ts, values in
 * config/points.ts). Points are worked out from user_stats when needed;
 * the only stored thing is each member's highest announced level, so every
 * level-up is posted to the feed exactly once.
 */
import { and, eq, lt, ne, sql } from "drizzle-orm"
import { POINTS_CONFIG } from "#lib/config/points.ts"
import { newId } from "#lib/domain/ids.ts"
import {
  configVersion,
  levelFor,
  levelSql,
  type PointsConfig,
  pointsSql,
} from "#lib/domain/points.ts"
import type { Db } from "../db/client.ts"
import { activities, appSettings, users, userStats } from "../db/schema.ts"

const VERSION_KEY = "points_version"

export async function pointsOf(
  db: Db,
  userId: number,
  config: PointsConfig = POINTS_CONFIG,
) {
  const row = await db.get<{ points: number | null }>(
    sql`SELECT ${sql.raw(pointsSql(config))} AS points FROM user_stats WHERE user_id = ${userId}`,
  )
  const points = row?.points ?? 0
  return { points, ...levelFor(points, config) }
}

/** Everyone who isn't deleted, best first (ties by name). */
export async function leaderboard(
  db: Db,
  config: PointsConfig = POINTS_CONFIG,
) {
  const rows = await db
    .select({
      username: users.username,
      displayName: users.displayName,
      avatarKey: users.avatarKey,
      isBirthdayPerson: users.isBirthdayPerson,
      points: sql<number>`coalesce(${sql.raw(pointsSql(config))}, 0)`.as(
        "points",
      ),
    })
    .from(users)
    .leftJoin(userStats, eq(userStats.userId, users.id))
    .where(ne(users.status, "deleted"))
    .orderBy(sql`points DESC`, users.displayName)
  // Shared places for equal points: 1, 2, 2, 4.
  let rank = 0
  return rows.map((row, i) => {
    if (i === 0 || row.points !== rows[i - 1].points) rank = i + 1
    return { ...row, rank, ...levelFor(row.points, config) }
  })
}

/**
 * After a config change, everyone's announced level is set to where they
 * stand now, without posting anything (no flood of level-ups at once).
 * Returns true when it re-baselined.
 */
async function rebaseline(db: Db, config: PointsConfig, version: string) {
  // The version only changes with a deploy, so once an isolate has seen it
  // match, the layout (every full page load) skips this round trip to D1.
  if (baselined.get(db) === version) return false
  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, VERSION_KEY))
  if (row?.value === version) {
    baselined.set(db, version)
    return false
  }
  await db.batch([
    db.update(users).set({
      levelReached: sql`coalesce((SELECT ${sql.raw(levelSql(config))} FROM user_stats WHERE user_stats.user_id = ${users.id}), 1)`,
    }),
    db
      .insert(appSettings)
      .values({ key: VERSION_KEY, value: version })
      .onConflictDoUpdate({ target: appSettings.key, set: { value: version } }),
  ])
  baselined.set(db, version)
  return true
}

/** Per database object (one per isolate): the points version known to be stored. */
const baselined = new WeakMap<Db, string>()

/**
 * Posts "Anna reached level 3" for everyone (or one member) whose points
 * passed a new level since it was last announced. One statement to find
 * them; writes only when someone actually levelled up.
 */
export async function announceLevelUps(
  db: Db,
  now: number,
  options: { userId?: number; config?: PointsConfig } = {},
) {
  const config = options.config ?? POINTS_CONFIG
  if (await rebaseline(db, config, configVersion(config))) return []
  const level = sql.raw(levelSql(config))
  const rows = await db.all<{ id: number; level: number }>(sql`
    SELECT users.id AS id, ${level} AS level
    FROM users JOIN user_stats ON user_stats.user_id = users.id
    WHERE users.status = 'active'
      AND ${level} > users.level_reached
      ${options.userId ? sql`AND users.id = ${options.userId}` : sql``}`)
  for (const { id, level: reached } of rows) {
    await db.batch([
      db
        .update(users)
        .set({ levelReached: reached })
        .where(and(eq(users.id, id), lt(users.levelReached, reached))),
      // The coalesce key makes a repeat (two requests at once) a no-op.
      db
        .insert(activities)
        .values({
          id: newId(now),
          kind: "level_up",
          feedClass: "event",
          actorId: id,
          data: { level: reached },
          coalesceKey: `level_up:${id}:${reached}`,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing(),
    ])
  }
  return rows
}
