import { and, eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import { POINTS_CONFIG } from "../../src/lib/config/points.ts"
import {
  configProblems,
  type PointsConfig,
} from "../../src/lib/domain/points.ts"
import { activities, users, userStats } from "../../src/lib/server/db/schema.ts"
import {
  announceLevelUps,
  leaderboard,
  pointsOf,
} from "../../src/lib/server/services/points.ts"
import {
  recentVisitors,
  recordVisit,
  VISIT_THROTTLE,
  VISITOR_LOG_SIZE,
} from "../../src/lib/server/services/visits.ts"
import { freshDb } from "./d1.ts"
import { makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

let clock = Date.UTC(2026, 10, 27, 12)
const tick = (ms = 1000) => (clock += ms)

/** A small config so the numbers are easy to follow. */
const config: PointsConfig = {
  points: {
    ...Object.fromEntries(Object.keys(POINTS_CONFIG.points).map((k) => [k, 0])),
    posts: 10,
    reactionsReceived: 1,
  } as PointsConfig["points"],
  levels: [
    { min: 0, sv: "Nykomling", en: "Newcomer" },
    { min: 20, sv: "Stammis", en: "Regular" },
    { min: 50, sv: "Legend", en: "Legend" },
  ],
}

const setStats = (
  userId: number,
  stats: { posts?: number; reactionsReceived?: number },
) => env.db.update(userStats).set(stats).where(eq(userStats.userId, userId))

const levelUps = async (userId: number) =>
  (
    await env.db
      .select({ data: activities.data })
      .from(activities)
      .where(
        and(eq(activities.kind, "level_up"), eq(activities.actorId, userId)),
      )
  ).map((row) => (row.data as { level: number }).level)

describe("points and levels", () => {
  it("the shipped config is valid", () => {
    expect(configProblems(POINTS_CONFIG)).toEqual([])
  })

  it("adds up stats, ranks everyone and shares places on ties", async () => {
    const anna = await makeUser(env.db, {
      username: "lb_anna",
      displayName: "Anna",
    })
    const bo = await makeUser(env.db, { username: "lb_bo", displayName: "Bo" })
    const cia = await makeUser(env.db, {
      username: "lb_cia",
      displayName: "Cia",
    })
    const gone = await makeUser(env.db, {
      username: "lb_gone",
      status: "deleted",
    })
    await setStats(anna, { posts: 2, reactionsReceived: 5 })
    await setStats(bo, { posts: 1, reactionsReceived: 15 })
    await setStats(cia, { posts: 0, reactionsReceived: 3 })
    await setStats(gone, { posts: 99 })

    expect(await pointsOf(env.db, anna, config)).toMatchObject({
      points: 25,
      number: 2,
      level: { sv: "Stammis" },
      next: { sv: "Legend" },
    })
    const board = (await leaderboard(env.db, config)).filter((row) =>
      row.username.startsWith("lb_"),
    )
    expect(board.map((row) => [row.username, row.points, row.number])).toEqual([
      ["lb_anna", 25, 2],
      ["lb_bo", 25, 2],
      ["lb_cia", 3, 1],
    ])
    const [first, second] = board
    expect(first.rank).toBe(second.rank)
  })

  it("announces each level-up once, after a silent first baseline", async () => {
    const dana = await makeUser(env.db, { username: "lu_dana" })
    await setStats(dana, { posts: 3 }) // 30 points: level 2 already

    // First run with this config: everyone's level is taken as it is, quietly.
    expect(await announceLevelUps(env.db, tick(), { config })).toEqual([])
    expect(await levelUps(dana)).toEqual([])

    // Passing the next level is news, once.
    await setStats(dana, { posts: 5 })
    expect(
      await announceLevelUps(env.db, tick(), { userId: dana, config }),
    ).toEqual([{ id: dana, level: 3 }])
    expect(await announceLevelUps(env.db, tick(), { config })).toEqual([])
    expect(await levelUps(dana)).toEqual([3])
    const [row] = await env.db
      .select({ levelReached: users.levelReached })
      .from(users)
      .where(eq(users.id, dana))
    expect(row.levelReached).toBe(3)

    // Placeholders (the birthday person before the reveal) aren't announced.
    const bp = await makeUser(env.db, {
      username: "lu_bp",
      status: "placeholder",
    })
    await setStats(bp, { reactionsReceived: 60 })
    expect(await announceLevelUps(env.db, tick(), { config })).toEqual([])
  })

  it("re-baselines quietly when the config changes", async () => {
    const erik = await makeUser(env.db, { username: "lu_erik" })
    await setStats(erik, { posts: 1 }) // 10 points: level 1 under `config`
    await announceLevelUps(env.db, tick(), { config })

    // Cheaper levels: Erik is suddenly level 3, but nobody floods the feed.
    const cheaper: PointsConfig = {
      ...config,
      levels: [
        config.levels[0],
        { ...config.levels[1], min: 5 },
        { ...config.levels[2], min: 10 },
      ],
    }
    expect(await announceLevelUps(env.db, tick(), { config: cheaper })).toEqual(
      [],
    )
    expect(await levelUps(erik)).toEqual([])
    const [row] = await env.db
      .select({ levelReached: users.levelReached })
      .from(users)
      .where(eq(users.id, erik))
    expect(row.levelReached).toBe(3)
  })
})

describe("the visitor log", () => {
  it("keeps the latest visitors, moves repeat visits up (throttled), skips yourself", async () => {
    const owner = await makeUser(env.db, { username: "vl_owner" })
    const visitors = []
    for (let i = 0; i < VISITOR_LOG_SIZE + 2; i++)
      visitors.push(await makeUser(env.db, { username: `vl_v${i}` }))
    for (const visitorId of visitors)
      await recordVisit(env.db, { profileId: owner, visitorId, now: tick() })
    await recordVisit(env.db, {
      profileId: owner,
      visitorId: owner,
      now: tick(),
    })

    let log = await recentVisitors(env.db, owner)
    expect(log).toHaveLength(VISITOR_LOG_SIZE)
    expect(log[0].username).toBe(`vl_v${VISITOR_LOG_SIZE + 1}`)
    expect(log.some((v) => v.username === "vl_owner")).toBe(false)

    // The first visitor comes back soon: nothing changes (no write).
    await recordVisit(env.db, {
      profileId: owner,
      visitorId: visitors[0],
      now: tick(),
    })
    log = await recentVisitors(env.db, owner)
    expect(log[0].username).toBe(`vl_v${VISITOR_LOG_SIZE + 1}`)

    // Later: they're on top again, and they still count once.
    await recordVisit(env.db, {
      profileId: owner,
      visitorId: visitors[0],
      now: tick(VISIT_THROTTLE + 1),
    })
    log = await recentVisitors(env.db, owner)
    expect(log[0].username).toBe("vl_v0")
    const [stats] = await env.db
      .select({ uniqueVisitors: userStats.uniqueVisitors })
      .from(userStats)
      .where(eq(userStats.userId, owner))
    expect(stats.uniqueVisitors).toBe(VISITOR_LOG_SIZE + 2)
  })

  it("leaves deleted members out", async () => {
    const owner = await makeUser(env.db, { username: "vl_owner2" })
    const gone = await makeUser(env.db, { username: "vl_gone" })
    await recordVisit(env.db, {
      profileId: owner,
      visitorId: gone,
      now: tick(),
    })
    await env.db
      .update(users)
      .set({ status: "deleted" })
      .where(eq(users.id, gone))
    expect(await recentVisitors(env.db, owner)).toEqual([])
  })
})
