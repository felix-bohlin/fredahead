import { eq, sql } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import {
  comments,
  friendships,
  photos,
  posts,
  r2Trash,
  reactions,
  subjects,
  users,
} from "../../src/lib/server/db/schema.ts"
import { isUniqueViolation } from "../../src/lib/server/db/guard.ts"
import { freshDb } from "./d1.ts"
import {
  makeComment,
  makePost,
  makeUser,
  nextId,
  react,
  stats,
  subject,
} from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

describe("user_stats", () => {
  it("every new user gets a zeroed stats row", async () => {
    const id = await makeUser(env.db)
    expect(await stats(env.db, id)).toMatchObject({
      posts: 0,
      reactionsReceived: 0,
      friends: 0,
    })
  })
})

describe("reactions", () => {
  it("count per emoji on the subject, and given/received (not for self)", async () => {
    const { db } = env
    const anna = await makeUser(db)
    const erik = await makeUser(db)
    const post = await makePost(db, anna)

    await react(db, post, erik, "like")
    await react(db, post, erik, "peach")
    await react(db, post, anna, "like") // own reaction: counts on the post only

    expect((await subject(db, post)).reactionCounts).toEqual({
      like: 2,
      peach: 1,
    })
    expect((await stats(db, erik)).reactionsGiven).toBe(2)
    expect((await stats(db, anna)).reactionsGiven).toBe(1)
    expect((await stats(db, anna)).reactionsReceived).toBe(2)

    await db
      .delete(reactions)
      .where(
        sql`subject_id = ${post} AND user_id = ${erik} AND emoji = 'peach'`,
      )
    expect((await subject(db, post)).reactionCounts).toEqual({ like: 2 })
    expect((await stats(db, anna)).reactionsReceived).toBe(1)
    expect((await stats(db, erik)).reactionsGiven).toBe(1)
  })

  it("rejects emoji outside the agreed set", async () => {
    const { db } = env
    const anna = await makeUser(db)
    const post = await makePost(db, anna)
    await expect(react(db, post, anna, "poop")).rejects.toThrow()
  })
})

describe("comments", () => {
  it("keep comment_count and written/received in step", async () => {
    const { db } = env
    const anna = await makeUser(db)
    const erik = await makeUser(db)
    const post = await makePost(db, anna)

    const c1 = await makeComment(db, post, erik)
    await makeComment(db, post, anna)
    expect((await subject(db, post)).commentCount).toBe(2)
    expect((await stats(db, anna)).commentsReceived).toBe(1)
    expect((await stats(db, erik)).commentsWritten).toBe(1)

    await db.delete(comments).where(eq(comments.id, c1))
    expect((await subject(db, post)).commentCount).toBe(1)
    expect((await stats(db, anna)).commentsReceived).toBe(0)
    expect((await stats(db, erik)).commentsWritten).toBe(0)
    // The comment's own subject row went with it.
    expect(await subject(db, c1)).toBeUndefined()
  })
})

describe("deleting a post", () => {
  it("cascades to its comments, their reactions, and takes back exactly what it earned", async () => {
    const { db } = env
    const anna = await makeUser(db)
    const erik = await makeUser(db)
    const lisa = await makeUser(db)

    // A second post keeps earnings that must survive, so a double decrement
    // can't hide behind the MAX(…, 0) clamp.
    const keep = await makePost(db, anna)
    await react(db, keep, erik, "heart")
    await makeComment(db, keep, lisa)

    const doomed = await makePost(db, anna)
    await react(db, doomed, erik, "like")
    await react(db, doomed, lisa, "fire")
    const comment = await makeComment(db, doomed, erik)
    await react(db, comment, lisa, "joy")

    expect(await stats(db, anna)).toMatchObject({
      posts: 2,
      reactionsReceived: 3,
      commentsReceived: 2,
    })

    await db.delete(posts).where(eq(posts.id, doomed))

    expect(await subject(db, doomed)).toBeUndefined()
    expect(await subject(db, comment)).toBeUndefined()
    const left = await db
      .select()
      .from(reactions)
      .where(sql`subject_id IN (${doomed}, ${comment})`)
    expect(left).toEqual([])

    expect(await stats(db, anna)).toMatchObject({
      posts: 1,
      reactionsReceived: 1,
      commentsReceived: 1,
    })
    expect(await stats(db, erik)).toMatchObject({
      reactionsGiven: 1,
      commentsWritten: 0,
      reactionsReceived: 0,
    })
    expect(await stats(db, lisa)).toMatchObject({
      reactionsGiven: 0,
      commentsWritten: 1,
    })
  })

  it("works the same when deleting the subject row directly", async () => {
    const { db } = env
    const anna = await makeUser(db)
    const erik = await makeUser(db)
    const post = await makePost(db, anna)
    await react(db, post, erik)

    await db.delete(subjects).where(eq(subjects.id, post))
    expect(await db.select().from(posts).where(eq(posts.id, post))).toEqual([])
    expect(await stats(db, anna)).toMatchObject({
      posts: 0,
      reactionsReceived: 0,
    })
    expect((await stats(db, erik)).reactionsGiven).toBe(0)
  })
})

describe("posts", () => {
  it("count timeline posts, polls and wall posts", async () => {
    const { db } = env
    const anna = await makeUser(db)
    const erik = await makeUser(db)
    await makePost(db, anna)
    await makePost(db, anna, { kind: "poll" })
    const wall = await makePost(db, anna, { wallOwnerId: erik })

    expect(await stats(db, anna)).toMatchObject({
      posts: 2,
      polls: 1,
      wallPostsWritten: 1,
    })
    expect((await stats(db, erik)).wallPostsReceived).toBe(1)

    await db.delete(posts).where(eq(posts.id, wall))
    expect((await stats(db, anna)).wallPostsWritten).toBe(0)
    expect((await stats(db, erik)).wallPostsReceived).toBe(0)
  })

  it("rejects polls on walls", async () => {
    const { db } = env
    const anna = await makeUser(db)
    const erik = await makeUser(db)
    await expect(
      makePost(db, anna, { wallOwnerId: erik, kind: "poll" }),
    ).rejects.toThrow()
  })
})

describe("photos", () => {
  it("count once ready and queue both R2 objects on delete", async () => {
    const { db } = env
    const anna = await makeUser(db)
    const id = nextId()
    await db.batch([
      db
        .insert(subjects)
        .values({ id, kind: "photo", ownerId: anna, createdAt: 1 }),
      db.insert(photos).values({
        id,
        uploaderId: anna,
        key: `k${id}`,
        width: 1,
        height: 1,
        bytes: 1,
        state: "unattached",
        createdAt: 1,
      }),
    ])
    expect((await stats(db, anna)).photos).toBe(0)

    await db.update(photos).set({ state: "ready" }).where(eq(photos.id, id))
    expect((await stats(db, anna)).photos).toBe(1)

    await db.delete(photos).where(eq(photos.id, id))
    expect((await stats(db, anna)).photos).toBe(0)
    expect(await subject(db, id)).toBeUndefined()
    const trash = await db
      .select({ key: r2Trash.key })
      .from(r2Trash)
      .where(sql`key LIKE ${`p/k${id}/%`}`)
    expect(trash.map((t) => t.key).sort()).toEqual([
      `p/k${id}/f.webp`,
      `p/k${id}/t.webp`,
    ])
  })
})

describe("social constraints", () => {
  it("counts friends on both sides and stores pairs low id first", async () => {
    const { db } = env
    const a = await makeUser(db)
    const b = await makeUser(db)
    await db
      .insert(friendships)
      .values({ userLow: a, userHigh: b, createdAt: 1 })
    expect((await stats(db, a)).friends).toBe(1)
    expect((await stats(db, b)).friends).toBe(1)
    await expect(
      db.insert(friendships).values({ userLow: b, userHigh: a, createdAt: 1 }),
    ).rejects.toThrow()
  })

  it("makes best friends exclusive", async () => {
    const { db } = env
    const a = await makeUser(db)
    const b = await makeUser(db)
    const c = await makeUser(db)
    await db.update(users).set({ bestFriendId: b }).where(eq(users.id, a))
    const taken = await db
      .update(users)
      .set({ bestFriendId: b })
      .where(eq(users.id, c))
      .catch((e: unknown) => e)
    expect(isUniqueViolation(taken, "users.best_friend_id")).toBe(true)
    await expect(
      db.update(users).set({ bestFriendId: c }).where(eq(users.id, c)),
    ).rejects.toThrow()
  })

  it("allows only one birthday person and lowercase usernames", async () => {
    const { db } = env
    await makeUser(db, { isBirthdayPerson: true, status: "placeholder" })
    const second = await makeUser(db, { isBirthdayPerson: true }).catch(
      (e: unknown) => e,
    )
    expect(isUniqueViolation(second, "users.is_birthday_person")).toBe(true)
    await expect(makeUser(db, { username: "Anna" })).rejects.toThrow()
  })
})
