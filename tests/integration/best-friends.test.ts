import { and, desc, eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import {
  activities,
  bfRequests,
  notifications,
  users,
} from "../../src/lib/server/db/schema.ts"
import {
  bfAccept,
  bfDrop,
  bfEnd,
  bfRequest,
  bestFriendName,
  bfStatus,
} from "../../src/lib/server/services/best-friends.ts"
import { friendAction } from "../../src/lib/server/services/friends.ts"
import { freshDb } from "./d1.ts"
import { makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

let clock = Date.UTC(2026, 10, 27, 12)
const tick = () => (clock += 1000)
const member = async (name: string): Promise<Viewer> => ({
  id: await makeUser(env.db, { displayName: name }),
  role: "member",
  status: "active",
})
const befriend = async (a: Viewer, b: Viewer) => {
  await friendAction(env.db, {
    viewer: a,
    otherId: b.id,
    action: "request",
    now: tick(),
  })
  await friendAction(env.db, {
    viewer: b,
    otherId: a.id,
    action: "accept",
    now: tick(),
  })
}
const bfOf = async (id: number) =>
  (
    await env.db
      .select({ bf: users.bestFriendId })
      .from(users)
      .where(eq(users.id, id))
  )[0].bf
const eventsBy = (actorId: number) =>
  env.db
    .select({
      kind: activities.kind,
      target: activities.targetUserId,
      data: activities.data,
    })
    .from(activities)
    .where(
      and(eq(activities.actorId, actorId), eq(activities.feedClass, "event")),
    )
    .orderBy(desc(activities.id))
const notesFor = (id: number, kind: string) =>
  env.db
    .select({ actorId: notifications.actorId })
    .from(notifications)
    .where(and(eq(notifications.recipientId, id), eq(notifications.kind, kind)))

describe("best friends", () => {
  it("Salman drops Mudasir for Erik: one meme card, a 💔, and regained later", async () => {
    const salman = await member("Salman")
    const mudasir = await member("Mudasir")
    const erik = await member("Erik")
    await befriend(salman, mudasir)
    await befriend(salman, erik)

    // Strangers can't be asked.
    const stranger = await member("Stranger")
    expect(
      await bfRequest(env.db, {
        viewer: salman,
        otherId: stranger.id,
        now: tick(),
      }),
    ).toBe("not_friends")

    // Salman and Mudasir pair up (new).
    expect(
      await bfRequest(env.db, {
        viewer: salman,
        otherId: mudasir.id,
        now: tick(),
      }),
    ).toBe("requested")
    expect(await notesFor(mudasir.id, "bf_request")).toEqual([
      { actorId: salman.id },
    ])
    expect(
      await bfAccept(env.db, {
        viewer: mudasir,
        fromId: salman.id,
        now: tick(),
      }),
    ).toBe("paired")
    expect([await bfOf(salman.id), await bfOf(mudasir.id)]).toEqual([
      mudasir.id,
      salman.id,
    ])
    expect((await eventsBy(mudasir.id))[0]).toMatchObject({
      kind: "bf_new",
      target: salman.id,
    })
    expect(await notesFor(mudasir.id, "bf_request")).toEqual([])
    expect(await notesFor(salman.id, "bf_accepted")).toEqual([
      { actorId: mudasir.id },
    ])

    // Erik asks Salman; the profile warns Salman whom he'd drop.
    expect(
      await bfRequest(env.db, {
        viewer: erik,
        otherId: salman.id,
        now: tick(),
      }),
    ).toBe("requested")
    expect(await bfStatus(env.db, salman.id, erik.id)).toMatchObject({
      friends: true,
      received: true,
      together: false,
      wouldDrop: "Mudasir",
      theirs: null,
    })
    // Erik sees who Salman is best friends with now.
    expect(await bfStatus(env.db, erik.id, salman.id)).toMatchObject({
      sent: true,
      theirs: "Mudasir",
      wouldDrop: null,
    })
    expect(await bfStatus(env.db, salman.id, salman.id)).toBeNull()
    expect(
      await bfAccept(env.db, { viewer: salman, fromId: erik.id, now: tick() }),
    ).toBe("paired")
    expect([
      await bfOf(salman.id),
      await bfOf(erik.id),
      await bfOf(mudasir.id),
    ]).toEqual([erik.id, salman.id, null])
    expect((await eventsBy(salman.id))[0]).toEqual({
      kind: "bf_ended",
      target: mudasir.id,
      data: { newBestFriendId: erik.id, regained: false },
    })
    expect(await notesFor(mudasir.id, "bf_dropped")).toEqual([
      { actorId: salman.id },
    ])

    // Salman goes back to Mudasir: Erik is dropped, and it's a reunion.
    expect(
      await bfRequest(env.db, {
        viewer: salman,
        otherId: mudasir.id,
        now: tick(),
      }),
    ).toBe("requested")
    expect(
      await bfAccept(env.db, {
        viewer: mudasir,
        fromId: salman.id,
        now: tick(),
      }),
    ).toBe("paired")
    expect((await eventsBy(salman.id))[0]).toEqual({
      kind: "bf_ended",
      target: erik.id,
      data: { newBestFriendId: mudasir.id, regained: true },
    })
    expect(await bfOf(erik.id)).toBeNull()

    // Mudasir ends it alone: a solo card.
    expect(
      await bfEnd(env.db, { viewer: mudasir, otherId: salman.id, now: tick() }),
    ).toBe("done")
    expect([await bfOf(salman.id), await bfOf(mudasir.id)]).toEqual([
      null,
      null,
    ])
    expect((await eventsBy(mudasir.id))[0]).toEqual({
      kind: "bf_ended",
      target: salman.id,
      data: { newBestFriendId: null, regained: false },
    })
    expect(
      await bfEnd(env.db, { viewer: mudasir, otherId: salman.id, now: tick() }),
    ).toBe("not_best_friends")
  })

  it("asking back accepts, one outgoing request at a time, decline and cancel", async () => {
    const a = await member("A")
    const b = await member("B")
    const c = await member("C")
    await befriend(a, b)
    await befriend(a, c)
    await bfRequest(env.db, { viewer: a, otherId: b.id, now: tick() })
    // Asking C replaces the request to B.
    await bfRequest(env.db, { viewer: a, otherId: c.id, now: tick() })
    expect(
      await env.db.select().from(bfRequests).where(eq(bfRequests.fromId, a.id)),
    ).toMatchObject([{ toId: c.id }])
    expect(
      await bfAccept(env.db, { viewer: b, fromId: a.id, now: tick() }),
    ).toBe("no_request")
    // C asking A back is an accept.
    expect(
      await bfRequest(env.db, { viewer: c, otherId: a.id, now: tick() }),
    ).toBe("paired")
    expect(await bfOf(a.id)).toBe(c.id)

    await bfRequest(env.db, { viewer: b, otherId: a.id, now: tick() })
    expect(
      await bfDrop(env.db, { viewer: a, otherId: b.id, which: "decline" }),
    ).toBe("done")
    expect(
      await env.db.select().from(bfRequests).where(eq(bfRequests.fromId, b.id)),
    ).toEqual([])
    await bfRequest(env.db, { viewer: b, otherId: a.id, now: tick() })
    expect(
      await bfDrop(env.db, { viewer: b, otherId: a.id, which: "cancel" }),
    ).toBe("done")
    expect(
      await env.db.select().from(bfRequests).where(eq(bfRequests.fromId, b.id)),
    ).toEqual([])
  })

  it("refuses an accept when the two stopped being friends meanwhile", async () => {
    const a = await member("A2")
    const b = await member("B2")
    await befriend(a, b)
    await bfRequest(env.db, { viewer: a, otherId: b.id, now: tick() })
    await friendAction(env.db, {
      viewer: b,
      otherId: a.id,
      action: "unfriend",
      now: tick(),
    })
    expect(
      await bfAccept(env.db, { viewer: b, fromId: a.id, now: tick() }),
    ).toBe("not_friends")
    expect(await bfOf(a.id)).toBeNull()
  })

  it("names the best friend for the notifications page, or null", async () => {
    const a = await member("Ada")
    const b = await member("Bea")
    expect(await bestFriendName(env.db, a.id)).toBeNull()
    await befriend(a, b)
    await bfRequest(env.db, { viewer: a, otherId: b.id, now: tick() })
    await bfAccept(env.db, { viewer: b, fromId: a.id, now: tick() })
    expect(await bestFriendName(env.db, a.id)).toBe("Bea")
    expect(await bestFriendName(env.db, b.id)).toBe("Ada")
  })
})
