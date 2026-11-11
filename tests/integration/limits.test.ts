import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import {
  DEFAULT_INVITE_LIMIT,
  INVITE_GRANT,
  uploadDay,
} from "../../src/lib/domain/limits.ts"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import { notifications, users } from "../../src/lib/server/db/schema.ts"
import {
  answerInviteRequest,
  createInvite,
  inviteAllowance,
  inviteRequests,
  requestMoreInvites,
  revokeInvite,
} from "../../src/lib/server/services/invites.ts"
import { reconcileMedia } from "../../src/lib/server/services/maintenance.ts"
import {
  addComposerPhoto,
  createAlbum,
  addPhoto,
  deletePhoto,
  setAvatar,
} from "../../src/lib/server/services/photos.ts"
import { uploadUsage } from "../../src/lib/server/services/uploads.ts"
import { sha256Hex } from "../../src/lib/domain/tokens.ts"
import { freshDb } from "./d1.ts"
import { makeUser, stats } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

const DAY = 24 * 60 * 60 * 1000
const t0 = Date.UTC(2026, 10, 25, 12)
let clock = t0
const tick = () => (clock += 1)
const viewer = (id: number, role: "member" | "admin" = "member"): Viewer => ({
  id,
  role,
  status: "active",
})
let keyN = 0
const nextKey = () => `limitskey${String(keyN++).padStart(13, "0")}`

describe("upload usage", () => {
  it("counts photo bytes and today's uploads, and frees bytes on delete", async () => {
    const anna = viewer(await makeUser(env.db))
    const album = await createAlbum(env.db, {
      viewer: anna,
      title: "Sommar",
      shared: false,
      now: tick(),
    })
    if (!album.ok) throw new Error("album")
    const add = async (bytes: number, at: number) => {
      const added = await addPhoto(env.db, {
        uploader: anna,
        albumId: album.id,
        key: nextKey(),
        width: 10,
        height: 10,
        bytes,
        caption: null,
        now: at,
      })
      if (!added.ok) throw new Error("photo")
      return added.id
    }
    const first = await add(1000, tick())
    await add(500, tick())
    await addComposerPhoto(env.db, {
      uploader: anna,
      key: nextKey(),
      width: 10,
      height: 10,
      bytes: 250,
      now: tick(),
    })
    expect(await uploadUsage(env.db, anna.id)).toMatchObject({
      memberBytes: 1750,
      uploadDay: uploadDay(clock),
      uploadsToday: 3,
    })

    // A new day starts the counter over.
    await add(100, clock + DAY)
    let usage = await uploadUsage(env.db, anna.id)
    expect(usage).toMatchObject({
      memberBytes: 1850,
      uploadDay: uploadDay(clock + DAY),
      uploadsToday: 1,
    })
    expect(usage.siteBytes).toBeGreaterThanOrEqual(1850)

    // Deleting gives the bytes back, but not the day's uploads.
    await deletePhoto(env.db, anna, first)
    usage = await uploadUsage(env.db, anna.id)
    expect(usage).toMatchObject({ memberBytes: 850, uploadsToday: 1 })
    expect((await stats(env.db, anna.id)).photos).toBe(2)
  })

  it("counts a new avatar as an upload today", async () => {
    const erik = await makeUser(env.db)
    await setAvatar(env.db, erik, "avatarkey0000000000001")
    await setAvatar(env.db, erik, "avatarkey0000000000002")
    await setAvatar(env.db, erik, null)
    expect(await uploadUsage(env.db, erik)).toMatchObject({
      memberBytes: 0,
      uploadDay: uploadDay(Date.now()),
      uploadsToday: 2,
    })
  })

  it("sums every member's photos for the site total", async () => {
    const a = viewer(await makeUser(env.db))
    const b = viewer(await makeUser(env.db))
    const before = (await uploadUsage(env.db, a.id)).siteBytes
    for (const [who, bytes] of [
      [a, 3000],
      [b, 4000],
    ] as const)
      await addComposerPhoto(env.db, {
        uploader: who,
        key: nextKey(),
        width: 10,
        height: 10,
        bytes,
        now: tick(),
      })
    expect((await uploadUsage(env.db, b.id)).siteBytes).toBe(before + 7000)
  })
})

describe("invite allowance", () => {
  it("stops a member at the limit; revoked and expired invites don't count", async () => {
    const anna = await makeUser(env.db)
    const tokens: string[] = []
    for (let i = 0; i < DEFAULT_INVITE_LIMIT; i++) {
      const created = await createInvite(env.db, {
        inviterId: anna,
        note: null,
        now: tick(),
      })
      if (!created.ok) throw new Error(`invite ${i}`)
      tokens.push(created.token)
    }
    expect(
      await createInvite(env.db, { inviterId: anna, note: null, now: tick() }),
    ).toEqual({ ok: false, problem: "limit" })
    expect(
      await inviteAllowance(env.db, {
        userId: anna,
        isAdmin: false,
        now: tick(),
      }),
    ).toEqual({ left: 0, requested: false })

    await revokeInvite(env.db, {
      inviterId: anna,
      tokenHash: await sha256Hex(tokens[0]),
      now: tick(),
    })
    expect(
      (await createInvite(env.db, { inviterId: anna, note: null, now: tick() }))
        .ok,
    ).toBe(true)
    // Two weeks on, the unused ones have expired and are free again.
    expect(
      (
        await inviteAllowance(env.db, {
          userId: anna,
          isAdmin: false,
          now: clock + 15 * DAY,
        })
      ).left,
    ).toBe(DEFAULT_INVITE_LIMIT)
  })

  it("never stops an admin", async () => {
    const admin = await makeUser(env.db, { role: "admin" })
    for (let i = 0; i <= DEFAULT_INVITE_LIMIT; i++) {
      const created = await createInvite(env.db, {
        inviterId: admin,
        note: null,
        now: tick(),
      })
      expect(created.ok).toBe(true)
    }
  })

  it("lets a member ask for more; an admin approves and they get more", async () => {
    const admin = await makeUser(env.db, { role: "admin" })
    const lisa = await makeUser(env.db)
    for (let i = 0; i < DEFAULT_INVITE_LIMIT; i++)
      await createInvite(env.db, { inviterId: lisa, note: null, now: tick() })

    expect(
      await requestMoreInvites(env.db, { userId: lisa, now: tick() }),
    ).toBe("requested")
    expect(
      await requestMoreInvites(env.db, { userId: lisa, now: tick() }),
    ).toBe("already")
    const asked = await env.db
      .select()
      .from(notifications)
      .where(eq(notifications.groupKey, `invite_request:${lisa}`))
    expect(asked.map((n) => [n.recipientId, n.kind, n.actorId])).toContainEqual(
      [admin, "invite_request", lisa],
    )
    expect(
      (await inviteRequests(env.db, tick())).find((r) => r.id === lisa),
    ).toMatchObject({
      inUse: DEFAULT_INVITE_LIMIT,
      limit: DEFAULT_INVITE_LIMIT,
    })

    expect(
      await answerInviteRequest(env.db, {
        userId: lisa,
        approve: true,
        now: tick(),
      }),
    ).toBe("approved")
    expect(
      await inviteAllowance(env.db, {
        userId: lisa,
        isAdmin: false,
        now: tick(),
      }),
    ).toEqual({ left: INVITE_GRANT, requested: false })
    const [row] = await env.db
      .select({ limit: users.inviteLimit })
      .from(users)
      .where(eq(users.id, lisa))
    expect(row.limit).toBe(DEFAULT_INVITE_LIMIT + INVITE_GRANT)
    // The admins' request notification is gone; Lisa is told.
    expect(
      await env.db
        .select()
        .from(notifications)
        .where(eq(notifications.groupKey, `invite_request:${lisa}`)),
    ).toEqual([])
    const told = await env.db
      .select({ kind: notifications.kind })
      .from(notifications)
      .where(eq(notifications.recipientId, lisa))
    expect(told).toContainEqual({ kind: "invites_granted" })
    expect(
      await answerInviteRequest(env.db, {
        userId: lisa,
        approve: true,
        now: tick(),
      }),
    ).toBe("not_found")
  })

  it("can be declined, and the member can ask again", async () => {
    await makeUser(env.db, { role: "admin" })
    const olle = await makeUser(env.db)
    await requestMoreInvites(env.db, { userId: olle, now: tick() })
    expect(
      await answerInviteRequest(env.db, {
        userId: olle,
        approve: false,
        now: tick(),
      }),
    ).toBe("declined")
    expect(
      await inviteAllowance(env.db, {
        userId: olle,
        isAdmin: false,
        now: tick(),
      }),
    ).toEqual({ left: DEFAULT_INVITE_LIMIT, requested: false })
    expect(
      await requestMoreInvites(env.db, { userId: olle, now: tick() }),
    ).toBe("requested")
  })
})

describe("media reconcile", () => {
  it("deletes day-old R2 objects that no photo or avatar points at", async () => {
    const uploader = viewer(await makeUser(env.db))
    const photoKey = nextKey()
    await addComposerPhoto(env.db, {
      uploader,
      key: photoKey,
      width: 10,
      height: 10,
      bytes: 1,
      now: tick(),
    })
    await setAvatar(env.db, uploader.id, "reconcileavatar0000001")
    for (const key of [
      `p/${photoKey}/f`,
      `p/${photoKey}/t`,
      "a/reconcileavatar0000001/f",
      "p/orphanedphoto00000001/f",
      "p/orphanedphoto00000001/t",
      "a/orphanedavatar0000001/f",
      "something/else",
    ])
      await env.media.put(key, "x")

    // Everything was just uploaded: too young to touch.
    const now = Date.now()
    expect(await reconcileMedia(env.db, env.media, now)).toMatchObject({
      orphansDeleted: 0,
    })
    const later = now + 2 * DAY
    expect(await reconcileMedia(env.db, env.media, later)).toMatchObject({
      orphansDeleted: 3,
    })
    const left = (await env.media.list()).objects.map((o) => o.key).sort()
    expect(left).toEqual(
      expect.arrayContaining([
        `p/${photoKey}/f`,
        `p/${photoKey}/t`,
        "a/reconcileavatar0000001/f",
        "something/else",
      ]),
    )
    expect(left).not.toContain("p/orphanedphoto00000001/f")
    expect(left).not.toContain("a/orphanedavatar0000001/f")
  })
})
