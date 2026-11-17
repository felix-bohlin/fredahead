import { eq } from "drizzle-orm"
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vite-plus/test"
import { DAY, HOUR } from "../../src/lib/domain/time.ts"
import {
  passphraseHash,
  randomToken,
  sha256Hex,
} from "../../src/lib/domain/tokens.ts"
import {
  checkSession,
  clearSessionCache,
} from "../../src/lib/server/auth/session.ts"
import {
  activities,
  adminLoginLinks,
  credentials,
  invites,
  notifications,
  users,
} from "../../src/lib/server/db/schema.ts"
import {
  addCredential,
  adminLinkInfo,
  checkSignUp,
  completePasskeyLogin,
  consumeAdminLink,
  createAdminLink,
  credentialForLogin,
  inviteInfo,
  registerFromInvite,
  removeCredential,
  type VerifiedCredential,
} from "../../src/lib/server/services/auth.ts"
import { freshDb } from "./d1.ts"
import { makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())
beforeEach(() => clearSessionCache())

const now = Date.UTC(2026, 10, 22, 10)

function fakeCredential(): VerifiedCredential {
  return {
    id: randomToken(16),
    publicKey: randomToken(64),
    counter: 0,
    transports: ["internal", "hybrid"],
    deviceType: "multiDevice",
    backedUp: true,
    aaguid: null,
    label: "iPhone · Safari",
  }
}

async function makeInvite(
  inviterId: number,
  extra: Partial<typeof invites.$inferInsert> = {},
) {
  const token = randomToken()
  await env.db.insert(invites).values({
    tokenHash: await sha256Hex(token),
    inviterId,
    createdAt: now - HOUR,
    expiresAt: now + 14 * DAY,
    ...extra,
  })
  return token
}

async function register(token: string, username: string) {
  return registerFromInvite(env.db, {
    inviteHash: await sha256Hex(token),
    displayName: "Lisa Larsson",
    username,
    handle: randomToken(16),
    credential: fakeCredential(),
    locale: "sv",
    uaLabel: "iPhone · Safari",
    now,
  })
}

describe("invites", () => {
  it("describe the invite and who sent it", async () => {
    const anna = await makeUser(env.db, { displayName: "Anna" })
    const token = await makeInvite(anna)
    expect(await inviteInfo(env.db, token, now)).toEqual({
      status: "ok",
      inviterName: "Anna",
    })
    expect((await inviteInfo(env.db, randomToken(), now)).status).toBe(
      "unknown",
    )
  })

  it("check sign-up details before the passkey ceremony", async () => {
    const anna = await makeUser(env.db)
    await makeUser(env.db, { username: "taken_name" })
    const token = await makeInvite(anna)
    const base = { inviteToken: token, displayName: "Lisa", now }

    expect(
      await checkSignUp(env.db, { ...base, username: " Lisa_L " }),
    ).toMatchObject({
      ok: true,
      username: "lisa_l",
      displayName: "Lisa",
    })
    expect(
      await checkSignUp(env.db, { ...base, username: "taken_name" }),
    ).toEqual({ ok: false, problem: "username_taken" })
    expect(await checkSignUp(env.db, { ...base, username: "admin" })).toEqual({
      ok: false,
      problem: "reserved_username",
    })
    expect(await checkSignUp(env.db, { ...base, username: "x" })).toEqual({
      ok: false,
      problem: "bad_username",
    })
    expect(
      await checkSignUp(env.db, {
        ...base,
        displayName: "  ",
        username: "lisa_ok",
      }),
    ).toEqual({ ok: false, problem: "bad_name" })
  })

  it("registering creates the member, passkey, session, event and notification, and uses up the invite", async () => {
    const anna = await makeUser(env.db)
    const token = await makeInvite(anna)
    const result = await register(token, "lisa_reg")
    if (!result.ok) throw new Error(result.problem)

    const [user] = await env.db
      .select()
      .from(users)
      .where(eq(users.id, result.userId))
    expect(user).toMatchObject({
      username: "lisa_reg",
      invitedBy: anna,
      role: "member",
      status: "active",
    })
    expect(
      await env.db
        .select()
        .from(credentials)
        .where(eq(credentials.userId, result.userId)),
    ).toHaveLength(1)
    const [invite] = await env.db
      .select()
      .from(invites)
      .where(eq(invites.tokenHash, await sha256Hex(token)))
    expect(invite).toMatchObject({ usedAt: now, usedBy: result.userId })
    expect((await checkSession(env.db, result.token, now + 1)).status).toBe(
      "valid",
    )

    const [joined] = await env.db
      .select()
      .from(activities)
      .where(eq(activities.actorId, result.userId))
    expect(joined).toMatchObject({
      kind: "joined",
      feedClass: "event",
      targetUserId: anna,
    })
    const [notice] = await env.db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientId, anna))
    expect(notice).toMatchObject({
      kind: "joined_via_invite",
      actorId: result.userId,
    })
  })

  it("refuses used, expired and unknown invites", async () => {
    const anna = await makeUser(env.db)
    const used = await makeInvite(anna, { usedAt: now - 1 })
    const expired = await makeInvite(anna, { expiresAt: now })
    expect(await register(used, "u_used")).toEqual({
      ok: false,
      problem: "used",
    })
    expect(await register(expired, "u_expired")).toEqual({
      ok: false,
      problem: "expired",
    })
    expect(await register(randomToken(), "u_unknown")).toEqual({
      ok: false,
      problem: "unknown",
    })
  })

  it("lets only one of two simultaneous sign-ups use an invite", async () => {
    const anna = await makeUser(env.db)
    const token = await makeInvite(anna)
    const results = await Promise.all([
      register(token, "racer_one"),
      register(token, "racer_two"),
    ])
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, problem: "used" })
    // The loser left nothing behind.
    const racers = await env.db
      .select()
      .from(users)
      .where(eq(users.invitedBy, anna))
    expect(racers).toHaveLength(1)
  })

  it("reports a username taken between the check and the ceremony", async () => {
    const anna = await makeUser(env.db)
    await makeUser(env.db, { username: "late_taken" })
    const token = await makeInvite(anna)
    expect(await register(token, "late_taken")).toEqual({
      ok: false,
      problem: "username_taken",
    })
    // …and the invite stays usable.
    expect((await inviteInfo(env.db, token, now)).status).toBe("ok")
  })
})

describe("passkey login", () => {
  it("starts a session and records use only when something changed", async () => {
    const anna = await makeUser(env.db)
    const credential = fakeCredential()
    await addCredential(env.db, anna, credential, now - 2 * DAY)

    const found = await credentialForLogin(env.db, credential.id)
    expect(found).toMatchObject({
      userId: anna,
      userStatus: "active",
      counter: 0,
    })

    const login = await completePasskeyLogin(env.db, {
      credentialId: credential.id,
      userId: anna,
      previousCounter: 0,
      newCounter: 0,
      lastUsedAt: found!.lastUsedAt,
      uaLabel: null,
      now,
    })
    expect((await checkSession(env.db, login.token, now + 1)).status).toBe(
      "valid",
    )
    expect((await credentialForLogin(env.db, credential.id))!.lastUsedAt).toBe(
      now,
    )
  })
})

describe("admin login links", () => {
  it("work once, for a day", async () => {
    const admin = await makeUser(env.db, { role: "admin" })
    const anna = await makeUser(env.db, { displayName: "Anna" })
    const token = await createAdminLink(env.db, {
      userId: anna,
      createdBy: admin,
      now,
    })

    expect(await adminLinkInfo(env.db, token, now)).toEqual({
      status: "ok",
      displayName: "Anna",
      needsPassphrase: false,
    })
    const first = await consumeAdminLink(env.db, {
      token,
      uaLabel: null,
      now: now + 1000,
    })
    expect(first.ok).toBe(true)
    if (first.ok)
      expect((await checkSession(env.db, first.token, now + 2000)).status).toBe(
        "valid",
      )
    expect(
      await consumeAdminLink(env.db, { token, uaLabel: null, now: now + 2000 }),
    ).toEqual({ ok: false, problem: "used" })

    const late = await createAdminLink(env.db, {
      userId: anna,
      createdBy: admin,
      now,
    })
    expect(
      await consumeAdminLink(env.db, {
        token: late,
        uaLabel: null,
        now: now + DAY,
      }),
    ).toEqual({ ok: false, problem: "expired" })
  })

  // The workflow's links (in a run summary anyone can read) carry one.
  async function guardedLink(passphrase: string) {
    const anna = await makeUser(env.db, { displayName: "Anna" })
    const token = await createAdminLink(env.db, {
      userId: anna,
      createdBy: null,
      now,
    })
    await env.db
      .update(adminLoginLinks)
      .set({ passphraseHash: await passphraseHash(token, passphrase) })
      .where(eq(adminLoginLinks.tokenHash, await sha256Hex(token)))
    return token
  }

  it("ask for their passphrase when they have one", async () => {
    const token = await guardedLink("korv med bröd")
    expect((await adminLinkInfo(env.db, token, now)).needsPassphrase).toBe(true)
    const use = (passphrase: string | null) =>
      consumeAdminLink(env.db, { token, passphrase, uaLabel: null, now })

    // An empty field isn't a try; a wrong passphrase is.
    expect(await use(null)).toEqual({
      ok: false,
      problem: "passphrase",
      triesLeft: 5,
    })
    expect(await use("korv")).toEqual({
      ok: false,
      problem: "passphrase",
      triesLeft: 4,
    })
    // Spaces around it don't count.
    const right = await use("  korv med bröd ")
    expect(right.ok).toBe(true)
    if (right.ok)
      expect((await checkSession(env.db, right.token, now + 1)).status).toBe(
        "valid",
      )
    expect(await use("korv med bröd")).toEqual({ ok: false, problem: "used" })
  })

  it("are used up by the fifth wrong passphrase", async () => {
    const token = await guardedLink("korv med bröd")
    const use = (passphrase: string) =>
      consumeAdminLink(env.db, { token, passphrase, uaLabel: null, now })
    for (const left of [4, 3, 2, 1])
      expect(await use("gissning")).toEqual({
        ok: false,
        problem: "passphrase",
        triesLeft: left,
      })
    expect(await use("gissning")).toEqual({ ok: false, problem: "used" })
    // Even the right one is too late now.
    expect(await use("korv med bröd")).toEqual({ ok: false, problem: "used" })
    expect((await adminLinkInfo(env.db, token, now)).status).toBe("used")
  })

  it("don't work for deleted accounts", async () => {
    const gone = await makeUser(env.db, { status: "deleted" })
    const token = await createAdminLink(env.db, {
      userId: gone,
      createdBy: null,
      now,
    })
    expect((await adminLinkInfo(env.db, token, now)).status).toBe("unknown")
    expect(
      await consumeAdminLink(env.db, { token, uaLabel: null, now }),
    ).toEqual({ ok: false, problem: "used" })
  })
})

describe("managing passkeys", () => {
  it("never removes the last one", async () => {
    const anna = await makeUser(env.db)
    const phone = fakeCredential()
    const laptop = fakeCredential()
    await addCredential(env.db, anna, phone, now)
    await addCredential(env.db, anna, laptop, now)

    expect(await removeCredential(env.db, anna, phone.id)).toBe("removed")
    expect(await removeCredential(env.db, anna, laptop.id)).toBe("last")
    expect(await removeCredential(env.db, anna, "nope")).toBe("not_found")

    const erik = await makeUser(env.db)
    expect(await removeCredential(env.db, erik, laptop.id)).toBe("not_found")
  })
})
