import { and, eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import { randomToken, sha256Hex } from "../../src/lib/domain/tokens.ts"
import {
  activities,
  credentials,
  notifications,
  users,
} from "../../src/lib/server/db/schema.ts"
import type { VerifiedCredential } from "../../src/lib/server/services/auth.ts"
import {
  claimAccount,
  claimInfo,
  createClaimLink,
  revealStats,
  saveBirthdayPerson,
  saveRevealDate,
  seedingProgress,
} from "../../src/lib/server/services/birthday.ts"
import {
  announceBirthdays,
  birthdaysToday,
  celebrations,
  forgetBirthdays,
} from "../../src/lib/server/services/celebrations.ts"
import { freshDb } from "./d1.ts"
import { makePost, makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

const credential = (): VerifiedCredential => ({
  id: randomToken(16),
  publicKey: randomToken(64),
  counter: 0,
  transports: ["internal"],
  deviceType: "multiDevice",
  backedUp: true,
  aaguid: null,
  label: "iPhone · Safari",
})

const revealMorning = Date.UTC(2026, 11, 3, 8) // 09:00 in Stockholm

describe("the claim (reveal day)", () => {
  it("needs the birthday person first", async () => {
    expect(await createClaimLink(env.db)).toEqual({
      ok: false,
      problem: "no_bp",
    })
  })

  it("turns the placeholder into an active co-admin with a passkey, once", async () => {
    const anna = await makeUser(env.db, { username: "rv_anna" })
    const bo = await makeUser(env.db, { username: "rv_bo" })
    expect(
      await saveBirthdayPerson(env.db, {
        displayName: "Fredrik Berg Anker",
        username: "fredrik",
        now: revealMorning - 30 * 86_400_000,
      }),
    ).toBe("created")
    const [bp] = await env.db
      .select()
      .from(users)
      .where(eq(users.username, "fredrik"))
    await makePost(env.db, anna, { wallOwnerId: bp.id })
    await makePost(env.db, bo, { wallOwnerId: bp.id })
    expect(await seedingProgress(env.db, revealMorning, 0)).not.toBeNull()

    // A new card cancels the old one.
    const first = await createClaimLink(env.db)
    const second = await createClaimLink(env.db)
    if (!first.ok || !second.ok) throw new Error("no claim link")
    expect(await claimInfo(env.db, first.token)).toBeNull()
    expect(await claimInfo(env.db, second.token)).toMatchObject({
      displayName: "Fredrik Berg Anker",
      username: "fredrik",
    })

    const claimHash = await sha256Hex(second.token)
    const passkey = credential()
    const claimed = await claimAccount(env.db, {
      claimHash,
      credential: passkey,
      locale: "sv",
      uaLabel: "iPhone · Safari",
      now: revealMorning,
    })
    expect(claimed).toMatchObject({ ok: true, userId: bp.id })

    const [after] = await env.db.select().from(users).where(eq(users.id, bp.id))
    expect(after).toMatchObject({
      status: "active",
      role: "admin",
      claimedAt: revealMorning,
      claimTokenHash: null,
      isBirthdayPerson: true,
    })
    const [stored] = await env.db
      .select({ userId: credentials.userId })
      .from(credentials)
      .where(eq(credentials.id, passkey.id))
    expect(stored.userId).toBe(bp.id)

    // Everyone hears about it; the feed says they're here; seeding is over.
    const told = await env.db
      .select({ recipientId: notifications.recipientId })
      .from(notifications)
      .where(
        and(
          eq(notifications.kind, "bp_arrived"),
          eq(notifications.actorId, bp.id),
        ),
      )
    expect(told.map((n) => n.recipientId).sort()).toEqual([anna, bo].sort())
    const [arrived] = await env.db
      .select({ data: activities.data })
      .from(activities)
      .where(and(eq(activities.kind, "joined"), eq(activities.actorId, bp.id)))
    expect(arrived.data).toEqual({ birthdayPerson: true })
    expect(await seedingProgress(env.db, revealMorning + 1, 0)).toBeNull()
    expect(await revealStats(env.db, bp.id)).toMatchObject({
      wallPosts: 2,
      writers: 2,
      members: 2,
    })

    // The card works once.
    expect(await claimInfo(env.db, second.token)).toBeNull()
    expect(
      await claimAccount(env.db, {
        claimHash,
        credential: credential(),
        locale: "sv",
        uaLabel: null,
        now: revealMorning + 1,
      }),
    ).toEqual({ ok: false, problem: "used" })
    expect(await createClaimLink(env.db)).toEqual({
      ok: false,
      problem: "claimed",
    })
  })
})

describe("birthdays", () => {
  it("are today's in Stockholm, leaplings on 28 Feb, announced once a year", async () => {
    const cia = await makeUser(env.db, {
      username: "bd_cia",
      birthdayDay: 24,
      birthdayMonth: 12,
    })
    const leap = await makeUser(env.db, {
      username: "bd_leap",
      birthdayDay: 29,
      birthdayMonth: 2,
    })
    await makeUser(env.db, {
      username: "bd_gone",
      birthdayDay: 24,
      birthdayMonth: 12,
      status: "deleted",
    })
    forgetBirthdays()

    const christmasEve = Date.UTC(2026, 11, 24, 9)
    expect(
      (await birthdaysToday(env.db, christmasEve, 0)).map((p) => p.id),
    ).toEqual([cia])
    expect(
      (await birthdaysToday(env.db, Date.UTC(2027, 1, 28, 9), 0)).map(
        (p) => p.id,
      ),
    ).toEqual([leap])
    expect(await birthdaysToday(env.db, Date.UTC(2028, 1, 28, 9), 0)).toEqual(
      [],
    )

    expect(await announceBirthdays(env.db, christmasEve)).toBe(1)
    expect(await announceBirthdays(env.db, christmasEve + 3600_000)).toBe(1)
    const events = await env.db
      .select({ key: activities.coalesceKey })
      .from(activities)
      .where(and(eq(activities.kind, "birthday"), eq(activities.actorId, cia)))
    expect(events).toEqual([{ key: `birthday:${cia}:2026` }])
  })

  it("put the birthday person's banner up on launch day only", async () => {
    forgetBirthdays()
    // No launch day set: no banner.
    await saveRevealDate(env.db, null)
    expect((await celebrations(env.db, revealMorning)).revealDay).toBeNull()

    await saveRevealDate(env.db, "2026-12-03")
    // Their birthday isn't known: a belated present.
    expect((await celebrations(env.db, revealMorning)).revealDay).toEqual({
      username: "fredrik",
      displayName: "Fredrik Berg Anker",
      birthday: false,
    })
    expect(
      (await celebrations(env.db, revealMorning + 86_400_000)).revealDay,
    ).toBeNull()

    // Launch day on their birthday: "happy birthday".
    await env.db
      .update(users)
      .set({ birthdayDay: 3, birthdayMonth: 12 })
      .where(eq(users.username, "fredrik"))
    expect(
      (await celebrations(env.db, revealMorning)).revealDay?.birthday,
    ).toBe(true)
    await saveRevealDate(env.db, null)
  })
})
