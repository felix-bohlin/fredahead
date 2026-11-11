import { and, eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import {
  activities,
  notifications,
  users,
} from "../../src/lib/server/db/schema.ts"
import {
  friendAction,
  friendsOf,
  incomingRequests,
  relation,
  setStatus,
} from "../../src/lib/server/services/friends.ts"
import { freshDb } from "./d1.ts"
import { makeUser, stats } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

let clock = Date.UTC(2026, 10, 26, 12)
const tick = () => (clock += 1000)
const member = async (): Promise<Viewer> => ({
  id: await makeUser(env.db),
  role: "member",
  status: "active",
})
const act = (
  viewer: Viewer,
  otherId: number,
  action: Parameters<typeof friendAction>[1]["action"],
) => friendAction(env.db, { viewer, otherId, action, now: tick() })
const notesFor = (userId: number) =>
  env.db
    .select()
    .from(notifications)
    .where(eq(notifications.recipientId, userId))

describe("friend requests", () => {
  it("asks, accepts, and tells the feed; counts go up on both sides", async () => {
    const anna = await member()
    const erik = await member()
    expect(await act(anna, erik.id, "request")).toBe("done")
    expect(await relation(env.db, anna.id, erik.id)).toBe("request_sent")
    expect(await relation(env.db, erik.id, anna.id)).toBe("request_received")
    expect((await incomingRequests(env.db, erik.id)).map((r) => r.id)).toEqual([
      anna.id,
    ])
    expect(await notesFor(erik.id)).toMatchObject([
      { kind: "friend_request", actorId: anna.id },
    ])
    // Asking twice does nothing.
    expect(await act(anna, erik.id, "request")).toBe("nothing")

    expect(await act(erik, anna.id, "accept")).toBe("done")
    expect(await relation(env.db, anna.id, erik.id)).toBe("friends")
    expect((await stats(env.db, anna.id)).friends).toBe(1)
    expect((await stats(env.db, erik.id)).friends).toBe(1)
    expect((await friendsOf(env.db, anna.id)).map((f) => f.id)).toEqual([
      erik.id,
    ])
    expect(await incomingRequests(env.db, erik.id)).toEqual([])
    // The request notification is gone; Anna hears it was accepted.
    expect(await notesFor(erik.id)).toEqual([])
    expect(await notesFor(anna.id)).toMatchObject([
      { kind: "friend_accepted", actorId: erik.id },
    ])
    const [event] = await env.db
      .select()
      .from(activities)
      .where(eq(activities.kind, "friends"))
    expect(event).toMatchObject({
      actorId: erik.id,
      targetUserId: anna.id,
      feedClass: "event",
    })
  })

  it("treats asking back as accepting, and supports decline, cancel and unfriend", async () => {
    const anna = await member()
    const erik = await member()
    const olle = await member()
    await act(anna, erik.id, "request")
    expect(await act(erik, anna.id, "request")).toBe("done")
    expect(await relation(env.db, anna.id, erik.id)).toBe("friends")

    await act(olle, anna.id, "request")
    expect(await act(anna, olle.id, "decline")).toBe("done")
    expect(await relation(env.db, anna.id, olle.id)).toBe("none")
    expect(
      await notesFor(anna.id).then((n) =>
        n.filter((x) => x.kind === "friend_request"),
      ),
    ).toEqual([])

    await act(olle, erik.id, "request")
    expect(await act(olle, erik.id, "cancel")).toBe("done")
    expect(await relation(env.db, olle.id, erik.id)).toBe("none")

    // Unfriending also ends a best friendship between the two.
    await env.db
      .update(users)
      .set({ bestFriendId: erik.id })
      .where(eq(users.id, anna.id))
    await env.db
      .update(users)
      .set({ bestFriendId: anna.id })
      .where(eq(users.id, erik.id))
    expect(await act(anna, erik.id, "unfriend")).toBe("done")
    expect(await relation(env.db, anna.id, erik.id)).toBe("none")
    const both = await env.db
      .select({ id: users.id, bf: users.bestFriendId })
      .from(users)
      .where(and(eq(users.status, "active")))
    expect(
      both.filter((u) => u.id === anna.id || u.id === erik.id).map((u) => u.bf),
    ).toEqual([null, null])
    expect((await stats(env.db, anna.id)).friends).toBe(0)
  })

  it("can't befriend the birthday person's placeholder or yourself", async () => {
    const anna = await member()
    const placeholder = await makeUser(env.db, { status: "placeholder" })
    expect(await act(anna, placeholder, "request")).toBe("not_found")
    expect(await act(anna, anna.id, "request")).toBe("nothing")
  })
})

describe("status line", () => {
  it("sets, merges events within the hour, and clears", async () => {
    const anna = await member()
    expect(
      await setStatus(env.db, {
        viewer: anna,
        text: "Bakar tårta 🎂",
        now: tick(),
      }),
    ).toBe("saved")
    expect(
      await setStatus(env.db, {
        viewer: anna,
        text: "Tårtan är klar!",
        now: tick(),
      }),
    ).toBe("saved")
    expect(
      await setStatus(env.db, {
        viewer: anna,
        text: "x".repeat(81),
        now: tick(),
      }),
    ).toBe("too_long")
    const events = await env.db
      .select({ data: activities.data })
      .from(activities)
      .where(
        and(eq(activities.kind, "status"), eq(activities.actorId, anna.id)),
      )
    expect(events).toEqual([{ data: { text: "Tårtan är klar!", mood: null } }])
    const [row] = await env.db
      .select({ s: users.statusText })
      .from(users)
      .where(eq(users.id, anna.id))
    expect(row.s).toBe("Tårtan är klar!")
    expect(
      await setStatus(env.db, { viewer: anna, text: "  ", now: tick() }),
    ).toBe("cleared")
  })
})
