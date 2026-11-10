import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import { appSettings } from "../../src/lib/server/db/schema.ts"
import { addComment } from "../../src/lib/server/services/comments.ts"
import {
  listNotifications,
  markRead,
  pulse,
} from "../../src/lib/server/services/notifications.ts"
import { createPost } from "../../src/lib/server/services/posts.ts"
import { writeOnWall } from "../../src/lib/server/services/profiles.ts"
import { react } from "../../src/lib/server/services/reactions.ts"
import { freshDb } from "./d1.ts"
import { makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

let clock = Date.UTC(2026, 10, 24, 12)
const tick = () => (clock += 1000)
const member = async (): Promise<Viewer> => ({
  id: await makeUser(env.db),
  role: "member",
  status: "active",
})

describe("notifications and pulse", () => {
  it("lists grouped notifications newest first, counts unread and marks read", async () => {
    const anna = await member()
    const erik = await member()
    const olle = await member()
    const created = await createPost(env.db, {
      author: anna,
      body: "Hej",
      photoIds: [],
      now: tick(),
    })
    if (!created.ok) throw new Error("post")
    const wall = await writeOnWall(env.db, {
      author: erik,
      wallOwnerId: anna.id,
      body: "Grattis!",
      now: tick(),
    })
    if (!wall.ok) throw new Error("wall")
    await react(env.db, {
      viewer: erik,
      subjectId: created.postId,
      emoji: "cake",
      on: true,
      now: tick(),
    })
    await react(env.db, {
      viewer: erik,
      subjectId: created.postId,
      emoji: "like",
      on: true,
      now: tick(),
    })
    await addComment(env.db, {
      author: olle,
      parentId: created.postId,
      body: "Och en kommentar",
      now: tick(),
    })

    const before = await pulse(env.db, anna.id)
    expect(before.unread).toBe(3)
    expect(before.head).toBeGreaterThan(0)
    expect(before.minMs).toBe(0)

    const { items, next } = await listNotifications(env.db, anna.id)
    expect(next).toBeNull()
    expect(
      items.map((n) => [n.kind, n.count, n.subjectKind, n.onWall]),
    ).toEqual([
      ["comment", 1, "post", false],
      ["reaction", 2, "post", false],
      ["wall_post", 1, "post", true],
    ])
    expect(items[1]).toMatchObject({
      actorName: expect.any(String),
      data: { emoji: "like" },
      readAt: null,
    })

    // Only what was on screen gets marked read.
    await markRead(env.db, anna.id, items[1].updatedAt, tick())
    expect((await pulse(env.db, anna.id)).unread).toBe(1)
    await markRead(env.db, anna.id, items[0].updatedAt, tick())
    expect((await pulse(env.db, anna.id)).unread).toBe(0)
    // Erik's own feed head moved with Anna's post and his wall post.
    expect((await pulse(env.db, erik.id)).unread).toBe(0)
  })

  it("lets the server slow everyone down", async () => {
    const anna = await member()
    await env.db
      .insert(appSettings)
      .values({ key: "pulse_min_ms", value: 90_000 })
    expect((await pulse(env.db, anna.id)).minMs).toBe(90_000)
  })
})
