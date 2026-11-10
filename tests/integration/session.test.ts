import { eq } from "drizzle-orm"
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vite-plus/test"
import { DAY } from "../../src/lib/domain/time.ts"
import {
  checkSession,
  clearSessionCache,
  endAllSessions,
  endSession,
  newSession,
} from "../../src/lib/server/auth/session.ts"
import { sessions, users } from "../../src/lib/server/db/schema.ts"
import { freshDb } from "./d1.ts"
import { makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())
beforeEach(() => clearSessionCache())

const t0 = Date.UTC(2026, 10, 22)

async function login(userId: number, now = t0) {
  const s = await newSession(env.db, { userId, via: "passkey", now })
  await s.insert
  return s
}

describe("sessions", () => {
  it("validates a fresh session and returns the user", async () => {
    const anna = await makeUser(env.db, { username: "anna_s" })
    const { token } = await login(anna)
    const check = await checkSession(env.db, token, t0 + 1000)
    expect(check).toMatchObject({
      status: "valid",
      refreshed: false,
      user: { id: anna, username: "anna_s", role: "member" },
    })
  })

  it("stores only the token's hash", async () => {
    const anna = await makeUser(env.db)
    const { token } = await login(anna)
    const rows = await env.db
      .select()
      .from(sessions)
      .where(eq(sessions.userId, anna))
    expect(rows).toHaveLength(1)
    expect(rows[0].id).not.toBe(token)
    expect(rows[0].id).toMatch(/^[0-9a-f]{64}$/)
  })

  it("rejects missing, malformed and unknown tokens", async () => {
    expect(await checkSession(env.db, undefined, t0)).toEqual({
      status: "none",
    })
    expect(await checkSession(env.db, "nope", t0)).toEqual({ status: "none" })
    expect(await checkSession(env.db, "x".repeat(43), t0)).toEqual({
      status: "none",
    })
  })

  it("rolls forward once a month, then not again right away", async () => {
    const anna = await makeUser(env.db)
    const { token, expiresAt } = await login(anna)
    const later = t0 + 40 * DAY
    const first = await checkSession(env.db, token, later)
    expect(first).toMatchObject({ status: "valid", refreshed: true })
    expect(first.status === "valid" && first.expiresAt).toBeGreaterThan(
      expiresAt,
    )

    clearSessionCache()
    const second = await checkSession(env.db, token, later + 1000)
    expect(second).toMatchObject({ status: "valid", refreshed: false })
  })

  it("deletes expired sessions", async () => {
    const anna = await makeUser(env.db)
    const { token } = await login(anna)
    expect(await checkSession(env.db, token, t0 + 366 * DAY)).toEqual({
      status: "none",
    })
    expect(
      await env.db.select().from(sessions).where(eq(sessions.userId, anna)),
    ).toEqual([])
  })

  it("ends sessions of accounts that are no longer active", async () => {
    const anna = await makeUser(env.db)
    const { token } = await login(anna)
    await env.db
      .update(users)
      .set({ status: "deleted" })
      .where(eq(users.id, anna))
    expect(await checkSession(env.db, token, t0 + 1000)).toEqual({
      status: "none",
    })
  })

  it("logout ends one session, endAllSessions ends every one", async () => {
    const anna = await makeUser(env.db)
    const phone = await login(anna)
    const laptop = await login(anna)
    const check = await checkSession(env.db, phone.token, t0 + 1)
    if (check.status !== "valid") throw new Error("expected a valid session")

    await endSession(env.db, check.sessionId)
    expect(await checkSession(env.db, phone.token, t0 + 2)).toEqual({
      status: "none",
    })
    expect((await checkSession(env.db, laptop.token, t0 + 2)).status).toBe(
      "valid",
    )

    await endAllSessions(env.db, anna)
    expect(await checkSession(env.db, laptop.token, t0 + 3)).toEqual({
      status: "none",
    })
  })

  it("serves repeat checks from the cache without hitting D1", async () => {
    const anna = await makeUser(env.db)
    const { token } = await login(anna)
    await checkSession(env.db, token, t0 + 1)
    // Delete the row behind the cache's back: a cached check still passes…
    await env.db.delete(sessions).where(eq(sessions.userId, anna))
    expect((await checkSession(env.db, token, t0 + 30_000)).status).toBe(
      "valid",
    )
    // …but not after the cache TTL.
    expect(await checkSession(env.db, token, t0 + 61_000)).toEqual({
      status: "none",
    })
  })
})
