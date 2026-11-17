import { and, eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import { notifications, users } from "../../src/lib/server/db/schema.ts"
import {
  addComment,
  commentById,
  commentsFor,
  deleteComment,
  interactionsFor,
} from "../../src/lib/server/services/comments.ts"
import { createPost } from "../../src/lib/server/services/posts.ts"
import {
  myReactions,
  react,
  reactorsFor,
  reactorsOf,
} from "../../src/lib/server/services/reactions.ts"
import { freshDb } from "./d1.ts"
import { makeUser, stats, subject } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

let clock = Date.UTC(2026, 10, 23, 12)
const tick = () => (clock += 1000)
const member = async (
  role: "member" | "admin" = "member",
): Promise<Viewer> => ({
  id: await makeUser(env.db),
  role,
  status: "active",
})
const post = async (author: Viewer, body = "Hej") => {
  const created = await createPost(env.db, {
    author,
    body,
    photoIds: [],
    now: tick(),
  })
  if (!created.ok) throw new Error(created.problem)
  return created.postId
}
const notificationFor = async (recipientId: number, groupKey: string) => {
  const [row] = await env.db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.recipientId, recipientId),
        eq(notifications.groupKey, groupKey),
      ),
    )
  return row
}

describe("reactions", () => {
  it("counts per emoji, is idempotent, and groups the owner's notification", async () => {
    const anna = await member()
    const erik = await member()
    const olle = await member()
    const postId = await post(anna)

    expect(
      await react(env.db, {
        viewer: erik,
        subjectId: postId,
        emoji: "cake",
        on: true,
        now: tick(),
      }),
    ).toBe("done")
    expect(
      await react(env.db, {
        viewer: erik,
        subjectId: postId,
        emoji: "cake",
        on: true,
        now: tick(),
      }),
    ).toBe("done")
    await react(env.db, {
      viewer: erik,
      subjectId: postId,
      emoji: "like",
      on: true,
      now: tick(),
    })
    await react(env.db, {
      viewer: olle,
      subjectId: postId,
      emoji: "cake",
      on: true,
      now: tick(),
    })
    // Reacting to your own post doesn't notify you.
    await react(env.db, {
      viewer: anna,
      subjectId: postId,
      emoji: "heart",
      on: true,
      now: tick(),
    })

    expect((await subject(env.db, postId))?.reactionCounts).toEqual({
      cake: 2,
      like: 1,
      heart: 1,
    })
    expect((await stats(env.db, anna.id)).reactionsReceived).toBe(3)
    const note = await notificationFor(anna.id, `reaction:${postId}`)
    expect(note).toMatchObject({
      kind: "reaction",
      count: 3,
      actorId: olle.id,
      readAt: null,
    })

    // Marked read, then a new reaction makes it unread again.
    await env.db
      .update(notifications)
      .set({ readAt: tick() })
      .where(eq(notifications.id, note.id))
    await react(env.db, {
      viewer: olle,
      subjectId: postId,
      emoji: "fire",
      on: true,
      now: tick(),
    })
    expect(await notificationFor(anna.id, `reaction:${postId}`)).toMatchObject({
      count: 4,
      readAt: null,
    })

    expect(
      await react(env.db, {
        viewer: erik,
        subjectId: postId,
        emoji: "cake",
        on: false,
        now: tick(),
      }),
    ).toBe("done")
    expect((await subject(env.db, postId))?.reactionCounts).toEqual({
      cake: 1,
      like: 1,
      heart: 1,
      fire: 1,
    })
    expect((await myReactions(env.db, erik.id, [postId])).get(postId)).toEqual([
      "like",
    ])

    const who = await reactorsOf(env.db, postId)
    expect(who.map((group) => [group.id, group.people.length])).toEqual([
      ["like", 1],
      ["heart", 1],
      ["cake", 1],
      ["fire", 1],
    ])
    expect(
      await react(env.db, {
        viewer: erik,
        subjectId: 1,
        emoji: "like",
        on: true,
        now: tick(),
      }),
    ).toBe("not_found")

    // The page and the drawer read it per viewer; nothing for a missing subject.
    const seen = await reactorsFor(env.db, postId, erik.id)
    expect(seen?.kind).toBe("post")
    expect(seen?.groups).toEqual(who)
    expect(who[0]?.people[0]).toHaveProperty("avatarKey")
    expect(await reactorsFor(env.db, 1, erik.id)).toBeNull()
    expect(await reactorsFor(env.db, Number.NaN, erik.id)).toBeNull()
  })
})

describe("comments", () => {
  it("adds flat comments, notifies the owner once per item, and lists the latest", async () => {
    const anna = await member()
    const erik = await member()
    const postId = await post(anna)
    for (const body of ["Ett", "Två", "Tre"]) {
      const added = await addComment(env.db, {
        author: erik,
        parentId: postId,
        body,
        now: tick(),
      })
      expect(added.ok).toBe(true)
    }
    expect(
      await addComment(env.db, {
        author: erik,
        parentId: postId,
        body: "  ",
        now: tick(),
      }),
    ).toEqual({
      ok: false,
      problem: "empty",
    })
    expect((await subject(env.db, postId))?.commentCount).toBe(3)
    expect(await notificationFor(anna.id, `comment:${postId}`)).toMatchObject({
      kind: "comment",
      count: 3,
    })

    const all = await commentsFor(env.db, [postId])
    expect(all.get(postId)?.map((c) => c.body)).toEqual(["Ett", "Två", "Tre"])
    const latest = await commentsFor(env.db, [postId], { latest: 2 })
    expect(latest.get(postId)?.map((c) => c.body)).toEqual(["Två", "Tre"])

    // No comments on comments.
    const first = all.get(postId)![0]
    expect(
      await addComment(env.db, {
        author: anna,
        parentId: first.id,
        body: "Svar",
        now: tick(),
      }),
    ).toEqual({
      ok: false,
      problem: "not_found",
    })
    // But comments take reactions.
    await react(env.db, {
      viewer: anna,
      subjectId: first.id,
      emoji: "joy",
      on: true,
      now: tick(),
    })
    expect((await commentById(env.db, first.id))?.reactionCounts).toEqual({
      joy: 1,
    })
  })

  it("lets the author, the post's owner and admins delete comments", async () => {
    const anna = await member()
    const erik = await member()
    const olle = await member()
    const admin = await member("admin")
    const postId = await post(anna)
    const ids: number[] = []
    for (let i = 0; i < 3; i++) {
      const added = await addComment(env.db, {
        author: erik,
        parentId: postId,
        body: `K${i}`,
        now: tick(),
      })
      if (added.ok) ids.push(added.id)
    }
    expect(await deleteComment(env.db, olle, ids[0])).toEqual({
      ok: false,
      problem: "not_allowed",
    })
    expect(await deleteComment(env.db, erik, ids[0])).toEqual({
      ok: true,
      parentId: postId,
    })
    expect(await deleteComment(env.db, anna, ids[1])).toEqual({
      ok: true,
      parentId: postId,
    })
    expect(await deleteComment(env.db, admin, ids[2])).toEqual({
      ok: true,
      parentId: postId,
    })
    expect((await subject(env.db, postId))?.commentCount).toBe(0)
    expect((await stats(env.db, erik.id)).commentsWritten).toBe(0)
  })

  it("doesn't notify deleted accounts", async () => {
    const gone = await member()
    const erik = await member()
    const postId = await post(gone)
    await env.db
      .update(users)
      .set({ status: "deleted" })
      .where(eq(users.id, gone.id))
    await addComment(env.db, {
      author: erik,
      parentId: postId,
      body: "Hallå?",
      now: tick(),
    })
    await react(env.db, {
      viewer: erik,
      subjectId: postId,
      emoji: "sad",
      on: true,
      now: tick(),
    })
    expect(await notificationFor(gone.id, `comment:${postId}`)).toBeUndefined()
    expect(await notificationFor(gone.id, `reaction:${postId}`)).toBeUndefined()
  })
})

describe("interactionsFor", () => {
  it("gives the latest comments and the viewer's reactions on posts and comments", async () => {
    const anna = await member()
    const erik = await member()
    const postId = await post(anna)
    const otherPost = await post(anna, "Inga kommentarer")
    for (const body of ["Gammal", "Ny", "Nyast"]) {
      const added = await addComment(env.db, {
        author: erik,
        parentId: postId,
        body,
        now: tick(),
      })
      if (!added.ok) throw new Error(added.problem)
    }
    const shown = (await commentsFor(env.db, [postId])).get(postId)!
    const [old, newer] = shown
    for (const [subjectId, emoji] of [
      [postId, "heart"],
      [newer.id, "joy"],
      [old.id, "like"], // on a comment the page doesn't show
    ] as const)
      await react(env.db, {
        viewer: anna,
        subjectId,
        emoji,
        on: true,
        now: tick(),
      })

    const result = await interactionsFor(
      env.db,
      anna,
      [
        { id: postId, ownerId: anna.id },
        { id: otherPost, ownerId: anna.id },
      ],
      { latest: 2 },
    )
    const onPost = result.get(postId)!
    expect(onPost.mine).toEqual(["heart"])
    expect(onPost.comments.map((c) => [c.body, c.mine, c.canDelete])).toEqual([
      ["Ny", ["joy"], true],
      ["Nyast", [], true],
    ])
    expect(result.get(otherPost)).toEqual({ mine: [], comments: [] })
  })
})
