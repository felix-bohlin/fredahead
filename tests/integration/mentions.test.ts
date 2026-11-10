import { and, eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import { SHOUT_COOLDOWN_MS, SHOUT_WINDOW } from "../../src/lib/domain/shouts.ts"
import { notifications } from "../../src/lib/server/db/schema.ts"
import { addComment } from "../../src/lib/server/services/comments.ts"
import { pulse } from "../../src/lib/server/services/notifications.ts"
import { createPost, editPost } from "../../src/lib/server/services/posts.ts"
import { writeOnWall } from "../../src/lib/server/services/profiles.ts"
import {
  deleteShout,
  latestShouts,
  postShout,
} from "../../src/lib/server/services/shouts.ts"
import { freshDb } from "./d1.ts"
import { makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

let clock = Date.UTC(2026, 10, 26, 12)
const tick = (ms = 2000) => (clock += ms)
const person = async (
  username: string,
  extra: {
    status?: "active" | "placeholder" | "deleted"
    role?: "member" | "admin"
  } = {},
): Promise<Viewer & { username: string }> => {
  const status = extra.status ?? "active"
  const role = extra.role ?? "member"
  const id = await makeUser(env.db, { username, status, role })
  return { id, role, status, username }
}

/** Who got a "mention" notification for this group. */
async function mentioned(groupKey: string) {
  const rows = await env.db
    .select({ recipientId: notifications.recipientId })
    .from(notifications)
    .where(
      and(
        eq(notifications.kind, "mention"),
        eq(notifications.groupKey, groupKey),
      ),
    )
  return rows.map((row) => row.recipientId).sort()
}

async function kindsFor(recipientId: number) {
  const rows = await env.db
    .select({ kind: notifications.kind })
    .from(notifications)
    .where(eq(notifications.recipientId, recipientId))
  return rows.map((row) => row.kind).sort()
}

describe("@mentions", () => {
  it("notify active members named in a post, once each, never the author", async () => {
    const anna = await person("anna")
    const bo = await person("bo_e")
    const fredrik = await person("fredrik", { status: "placeholder" })
    const gone = await person("gone", { status: "deleted" })
    const post = await createPost(env.db, {
      author: anna,
      body: "@bo_e och @BO_E, kolla! @anna @fredrik @gone @nobody",
      photoIds: [],
      now: tick(),
    })
    if (!post.ok) throw new Error(post.problem)
    expect(await mentioned(`mention:${post.postId}`)).toEqual([bo.id])
    expect(await kindsFor(fredrik.id)).toEqual([])
    expect(await kindsFor(gone.id)).toEqual([])

    // Editing tells only the newly mentioned.
    const cecilia = await person("cecilia")
    expect(
      await editPost(env.db, {
        viewer: anna,
        postId: post.postId,
        body: "@bo_e och @cecilia, kolla!",
        now: tick(),
      }),
    ).toBe("saved")
    expect(await mentioned(`mention:${post.postId}`)).toEqual(
      [bo.id, cecilia.id].sort(),
    )
  })

  it("don't double up with the wall post or comment notification", async () => {
    const dana = await person("dana")
    const erik = await person("erik")
    const filip = await person("filip")

    // Erik's own wall: he hears "wrote on your wall", not "mentioned you".
    const wall = await writeOnWall(env.db, {
      author: dana,
      wallOwnerId: erik.id,
      body: "Grattis @erik! Hälsa @filip",
      now: tick(),
    })
    if (!wall.ok) throw new Error(wall.problem)
    expect(await kindsFor(erik.id)).toEqual(["wall_post"])
    expect(await mentioned(`mention:${wall.postId}`)).toEqual([filip.id])

    // A comment on Erik's wall post: Dana (its author) hears "commented",
    // Filip "mentioned you" (with the comment as the subject).
    const comment = await addComment(env.db, {
      author: erik,
      parentId: wall.postId,
      body: "Tack @dana och @filip!",
      now: tick(),
    })
    if (!comment.ok) throw new Error(comment.problem)
    expect(await kindsFor(dana.id)).toEqual(["comment"])
    expect(await mentioned(`mention:${comment.id}`)).toEqual([filip.id])
  })

  it("are capped, so one text can't ping everyone", async () => {
    const names = Array.from({ length: 12 }, (_, i) => `cap${i}`)
    for (const name of names) await person(name)
    const author = await person("capper")
    const post = await createPost(env.db, {
      author,
      body: names.map((name) => `@${name}`).join(" "),
      photoIds: [],
      now: tick(),
    })
    if (!post.ok) throw new Error(post.problem)
    expect(await mentioned(`mention:${post.postId}`)).toHaveLength(10)
  })
})

describe("the shoutbox", () => {
  it("keeps the latest shouts in order and lets clients fetch only what's new", async () => {
    const gustav = await person("gustav")
    const hanna = await person("hanna")
    const before = await latestShouts(env.db)
    const first = await postShout(env.db, {
      author: gustav,
      body: "Hej  alla\n!",
      now: tick(),
    })
    const second = await postShout(env.db, {
      author: hanna,
      body: "Tjena @gustav",
      now: tick(),
    })
    if (!first.ok || !second.ok) throw new Error("shout failed")

    const all = await latestShouts(env.db)
    expect(all.complete).toBe(true)
    expect(
      all.shouts.slice(-2).map((s) => [s.body, s.author.username]),
    ).toEqual([
      ["Hej alla !", "gustav"],
      ["Tjena @gustav", "hanna"],
    ])
    const since = await latestShouts(env.db, first.id)
    expect(since).toEqual({ shouts: [all.shouts.at(-1)], complete: false })
    expect((await latestShouts(env.db, second.id)).shouts).toEqual([])
    expect(all.shouts.length).toBe(before.shouts.length + 2)

    // The mention points at the shout (there's no subject behind it).
    const [note] = await env.db
      .select()
      .from(notifications)
      .where(eq(notifications.groupKey, `mention:shout:${second.id}`))
    expect(note).toMatchObject({
      recipientId: gustav.id,
      actorId: hanna.id,
      kind: "mention",
      subjectId: null,
      data: { shoutId: second.id },
    })

    // The pulse knows the newest shout (for the button's dot).
    expect((await pulse(env.db, gustav.id)).shoutHead).toBe(second.id)
  })

  it("refuses empty, too fast and placeholder shouts", async () => {
    const ivar = await person("ivar")
    const bp = await person("bp_person", { status: "placeholder" })
    expect(
      await postShout(env.db, { author: ivar, body: "  \n ", now: tick() }),
    ).toEqual({
      ok: false,
      problem: "empty",
    })
    expect(
      await postShout(env.db, { author: ivar, body: "ett", now: tick() }),
    ).toMatchObject({
      ok: true,
    })
    expect(
      await postShout(env.db, {
        author: ivar,
        body: "två",
        now: tick(SHOUT_COOLDOWN_MS - 1),
      }),
    ).toEqual({ ok: false, problem: "too_soon" })
    expect(
      await postShout(env.db, {
        author: ivar,
        body: "tre",
        now: tick(SHOUT_COOLDOWN_MS),
      }),
    ).toMatchObject({ ok: true })
    expect(
      await postShout(env.db, { author: bp, body: "hej", now: tick() }),
    ).toEqual({
      ok: false,
      problem: "not_allowed",
    })
  })

  it("lets authors and admins delete, and takes the mention with it", async () => {
    const jonna = await person("jonna")
    const kalle = await person("kalle")
    const admin = await person("boss", { role: "admin" })
    const shout = await postShout(env.db, {
      author: jonna,
      body: "Hallå @kalle",
      now: tick(),
    })
    if (!shout.ok) throw new Error(shout.problem)
    expect(await deleteShout(env.db, kalle, shout.id)).toBe("not_allowed")
    expect(await deleteShout(env.db, jonna, shout.id)).toBe("deleted")
    expect(await deleteShout(env.db, jonna, shout.id)).toBe("not_found")
    expect(await mentioned(`mention:shout:${shout.id}`)).toEqual([])

    const other = await postShout(env.db, {
      author: jonna,
      body: "Igen",
      now: tick(),
    })
    if (!other.ok) throw new Error(other.problem)
    expect(await deleteShout(env.db, admin, other.id)).toBe("deleted")
  })

  it("shows only the latest window, and sends a client that far behind the whole window", async () => {
    const lisa = await person("lisa")
    const startedAt = (await latestShouts(env.db)).shouts.at(-1)?.id ?? 0
    for (let i = 0; i <= SHOUT_WINDOW; i++)
      await postShout(env.db, { author: lisa, body: `#${i}`, now: tick() })
    const all = await latestShouts(env.db)
    expect(all.shouts).toHaveLength(SHOUT_WINDOW)
    expect(all.shouts.at(-1)?.body).toBe(`#${SHOUT_WINDOW}`)
    expect(all.shouts[0].body).toBe("#1")
    const behind = await latestShouts(env.db, startedAt)
    expect(behind.complete).toBe(true)
    expect(behind.shouts).toEqual(all.shouts)
  })
})
