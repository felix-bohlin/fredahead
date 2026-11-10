import { eq, sql } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import {
  assertInBatch,
  isGuardFailure,
  isUniqueViolation,
} from "../../src/lib/server/db/guard.ts"
import { invites, users } from "../../src/lib/server/db/schema.ts"
import { freshDb } from "./d1.ts"
import { makeUser, nextId } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

describe("assertInBatch", () => {
  it("lets the batch through when the condition holds", async () => {
    const { db } = env
    const inviter = await makeUser(db)
    await db.insert(invites).values({
      tokenHash: "h1",
      inviterId: inviter,
      createdAt: 1,
      expiresAt: 2,
    })
    const newcomer = nextId()

    await db.batch([
      // Parameterized on purpose: that's what drizzle's raw db.run() broke on.
      assertInBatch(
        db,
        sql`(SELECT used_at FROM invites WHERE token_hash = ${"h1"}) IS NULL`,
      ),
      db
        .update(invites)
        .set({ usedAt: 5, usedBy: inviter })
        .where(eq(invites.tokenHash, "h1")),
      db.insert(users).values({
        id: newcomer,
        username: `n${newcomer}`.slice(0, 20),
        displayName: "N",
        webauthnHandle: `h${newcomer}`,
        createdAt: 1,
      }),
    ])
    expect(
      await db.select().from(users).where(eq(users.id, newcomer)),
    ).toHaveLength(1)
  })

  it("rolls back every statement when the condition fails", async () => {
    const { db } = env
    const inviter = await makeUser(db)
    await db.insert(invites).values({
      tokenHash: "h2",
      inviterId: inviter,
      createdAt: 1,
      expiresAt: 2,
      usedAt: 3,
    })
    const newcomer = nextId()

    const attempt = db.batch([
      assertInBatch(
        db,
        sql`(SELECT used_at FROM invites WHERE token_hash = ${"h2"}) IS NULL`,
      ),
      db.insert(users).values({
        id: newcomer,
        username: `n${newcomer}`.slice(0, 20),
        displayName: "N",
        webauthnHandle: `h${newcomer}`,
        createdAt: 1,
      }),
    ])
    const error = await attempt.catch((e: unknown) => e)
    expect(isGuardFailure(error)).toBe(true)
    expect(await db.select().from(users).where(eq(users.id, newcomer))).toEqual(
      [],
    )
  })

  it("rolls back earlier statements too, not just later ones", async () => {
    const { db } = env
    const before = nextId()
    const error = await db
      .batch([
        db.insert(users).values({
          id: before,
          username: `b${before}`.slice(0, 20),
          displayName: "B",
          webauthnHandle: `h${before}`,
          createdAt: 1,
        }),
        assertInBatch(db, sql`1 = 0`),
      ])
      .catch((e: unknown) => e)
    expect(isGuardFailure(error)).toBe(true)
    expect(await db.select().from(users).where(eq(users.id, before))).toEqual(
      [],
    )
  })

  it("tells unique violations apart", async () => {
    const { db } = env
    await makeUser(db, { username: "dupe" })
    const error = await makeUser(db, { username: "dupe" }).catch(
      (e: unknown) => e,
    )
    expect(isUniqueViolation(error, "users.username")).toBe(true)
    expect(isGuardFailure(error)).toBe(false)
  })
})
