import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import {
  activities,
  notifications,
  users,
} from "../../src/lib/server/db/schema.ts"
import {
  birthdayPerson,
  saveBirthdayPerson,
  saveRevealDate,
  seedingProgress,
} from "../../src/lib/server/services/birthday.ts"
import {
  createInvite,
  myInvites,
  revokeInvite,
} from "../../src/lib/server/services/invites.ts"
import { inviteInfo } from "../../src/lib/server/services/auth.ts"
import {
  deletePost,
  members,
  profileByUsername,
  wallPosts,
  writeOnWall,
} from "../../src/lib/server/services/profiles.ts"
import { sha256Hex } from "../../src/lib/domain/tokens.ts"
import { freshDb } from "./d1.ts"
import { makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

const now = Date.UTC(2026, 10, 22, 12)
const viewer = (id: number, role: "member" | "admin" = "member"): Viewer => ({
  id,
  role,
  status: "active",
})

describe("walls", () => {
  it("writing on a wall makes a post, a feed event and a notification", async () => {
    const anna = await makeUser(env.db, { displayName: "Anna" })
    const erik = await makeUser(env.db, { username: "erik_wall" })
    const result = await writeOnWall(env.db, {
      author: viewer(anna),
      wallOwnerId: erik,
      body: "  Grattis!\n\n\n\nKram  ",
      now,
    })
    if (!result.ok) throw new Error(result.problem)

    const { posts } = await wallPosts(env.db, erik)
    expect(posts[0]).toMatchObject({
      id: result.postId,
      body: "Grattis!\n\nKram",
      authorName: "Anna",
      commentCount: 0,
    })
    const [event] = await env.db
      .select()
      .from(activities)
      .where(eq(activities.subjectId, result.postId))
    expect(event).toMatchObject({
      kind: "wall_post",
      feedClass: "event",
      actorId: anna,
      targetUserId: erik,
    })
    const [notice] = await env.db
      .select()
      .from(notifications)
      .where(eq(notifications.subjectId, result.postId))
    expect(notice).toMatchObject({
      recipientId: erik,
      kind: "wall_post",
      actorId: anna,
    })

    const profile = await profileByUsername(env.db, "erik_wall")
    expect(profile?.wallPostsReceived).toBe(1)
  })

  it("doesn't notify you about your own wall", async () => {
    const anna = await makeUser(env.db)
    const result = await writeOnWall(env.db, {
      author: viewer(anna),
      wallOwnerId: anna,
      body: "Hej själv",
      now,
    })
    if (!result.ok) throw new Error(result.problem)
    expect(
      await env.db
        .select()
        .from(notifications)
        .where(eq(notifications.subjectId, result.postId)),
    ).toEqual([])
  })

  it("refuses empty, too long, and walls of deleted accounts", async () => {
    const anna = await makeUser(env.db)
    const gone = await makeUser(env.db, { status: "deleted" })
    expect(
      await writeOnWall(env.db, {
        author: viewer(anna),
        wallOwnerId: anna,
        body: "  \n ",
        now,
      }),
    ).toEqual({ ok: false, problem: "empty" })
    expect(
      await writeOnWall(env.db, {
        author: viewer(anna),
        wallOwnerId: anna,
        body: "x".repeat(2001),
        now,
      }),
    ).toEqual({ ok: false, problem: "too_long" })
    expect(
      await writeOnWall(env.db, {
        author: viewer(anna),
        wallOwnerId: gone,
        body: "hej",
        now,
      }),
    ).toEqual({ ok: false, problem: "not_allowed" })
  })

  it("lets friends write on the birthday person's placeholder wall", async () => {
    const anna = await makeUser(env.db)
    const bp = await makeUser(env.db, { status: "placeholder" })
    expect(
      (
        await writeOnWall(env.db, {
          author: viewer(anna),
          wallOwnerId: bp,
          body: "Snart!",
          now,
        })
      ).ok,
    ).toBe(true)
  })

  it("deletes for author, wall owner and admins, and cleans up the event", async () => {
    const anna = await makeUser(env.db)
    const erik = await makeUser(env.db)
    const lisa = await makeUser(env.db)
    const admin = await makeUser(env.db, { role: "admin" })
    const post = async () => {
      const r = await writeOnWall(env.db, {
        author: viewer(anna),
        wallOwnerId: erik,
        body: "hej",
        now,
      })
      if (!r.ok) throw new Error(r.problem)
      return r.postId
    }

    const p1 = await post()
    expect(await deletePost(env.db, viewer(lisa), p1)).toBe("not_allowed")
    expect(await deletePost(env.db, viewer(erik), p1)).toBe("deleted")
    expect(
      await env.db
        .select()
        .from(activities)
        .where(eq(activities.subjectId, p1)),
    ).toEqual([])
    expect(
      await env.db
        .select()
        .from(notifications)
        .where(eq(notifications.subjectId, p1)),
    ).toEqual([])

    expect(await deletePost(env.db, viewer(anna), await post())).toBe("deleted")
    expect(await deletePost(env.db, viewer(admin, "admin"), await post())).toBe(
      "deleted",
    )
    expect(await deletePost(env.db, viewer(admin, "admin"), 12345)).toBe(
      "not_found",
    )
  })

  it("pages by id", async () => {
    const anna = await makeUser(env.db)
    const wall = await makeUser(env.db)
    for (let i = 0; i < 23; i++) {
      await writeOnWall(env.db, {
        author: viewer(anna),
        wallOwnerId: wall,
        body: `#${i}`,
        now: now + i,
      })
    }
    const first = await wallPosts(env.db, wall)
    expect(first.posts).toHaveLength(20)
    expect(first.more).toBe(true)
    expect(first.posts[0].body).toBe("#22")
    const second = await wallPosts(env.db, wall, first.posts.at(-1)!.id)
    expect(second.posts.map((p) => p.body)).toEqual(["#2", "#1", "#0"])
    expect(second.more).toBe(false)
  })
})

describe("members and profiles", () => {
  it("hide deleted accounts", async () => {
    await makeUser(env.db, { username: "gone_member", status: "deleted" })
    expect(await profileByUsername(env.db, "gone_member")).toBe(null)
    expect(
      (await members(env.db)).some((m) => m.username === "gone_member"),
    ).toBe(false)
  })

  it("show who invited whom", async () => {
    const anna = await makeUser(env.db, {
      username: "anna_inv",
      displayName: "Anna",
    })
    await makeUser(env.db, { username: "lisa_inv", invitedBy: anna })
    expect(await profileByUsername(env.db, "lisa_inv")).toMatchObject({
      invitedByUsername: "anna_inv",
      invitedByName: "Anna",
    })
  })
})

describe("invites", () => {
  it("are listed newest first with their status, and can be revoked", async () => {
    const anna = await makeUser(env.db)
    const created = await createInvite(env.db, {
      inviterId: anna,
      note: "Till Lisa",
      now,
    })
    if (!created.ok) throw new Error("invite")
    const first = created.token
    await createInvite(env.db, { inviterId: anna, note: null, now: now + 1 })
    let list = await myInvites(env.db, anna, now + 2)
    expect(list.map((i) => [i.note, i.status])).toEqual([
      [null, "ok"],
      ["Till Lisa", "ok"],
    ])

    await revokeInvite(env.db, {
      inviterId: anna,
      tokenHash: await sha256Hex(first),
      now: now + 3,
    })
    list = await myInvites(env.db, anna, now + 4)
    expect(list[1].status).toBe("expired")
    expect((await inviteInfo(env.db, first, now + 4)).status).toBe("expired")
  })

  it("can't be revoked by someone else", async () => {
    const anna = await makeUser(env.db)
    const erik = await makeUser(env.db)
    const created = await createInvite(env.db, {
      inviterId: anna,
      note: null,
      now,
    })
    if (!created.ok) throw new Error("invite")
    const { token } = created
    await revokeInvite(env.db, {
      inviterId: erik,
      tokenHash: await sha256Hex(token),
      now,
    })
    expect((await inviteInfo(env.db, token, now)).status).toBe("ok")
  })
})

describe("the birthday person", () => {
  it("is created as a placeholder, renamed while unclaimed, and drives the seeding banner", async () => {
    // This test file's database has no birthday person yet.
    expect(await seedingProgress(env.db, Date.now(), 0)).toBe(null)
    expect(
      await saveBirthdayPerson(env.db, {
        displayName: "Freda",
        username: "freda",
        now,
      }),
    ).toBe("created")
    expect(
      await saveBirthdayPerson(env.db, {
        displayName: "Freda F",
        username: "freda_f",
        now,
      }),
    ).toBe("updated")
    const bp = await birthdayPerson(env.db)
    expect(bp).toMatchObject({
      displayName: "Freda F",
      username: "freda_f",
      status: "placeholder",
    })

    const anna = await makeUser(env.db)
    await writeOnWall(env.db, {
      author: viewer(anna),
      wallOwnerId: bp!.id,
      body: "Grattis!",
      now,
    })
    const progress = await seedingProgress(env.db, Date.now(), 0)
    expect(progress).toMatchObject({
      bp: { username: "freda_f" },
      wallPosts: 1,
      // No launch day yet: the banner says "soon".
      revealDate: null,
    })
    expect(progress!.members).toBeGreaterThan(0)
    await saveRevealDate(env.db, "2027-05-14")
    expect(await seedingProgress(env.db, Date.now(), 0)).toMatchObject({
      revealDate: "2027-05-14",
    })
    await saveRevealDate(env.db, null)
    expect(await seedingProgress(env.db, Date.now(), 0)).toMatchObject({
      revealDate: null,
    })

    // Once claimed: no more renaming, and no banner.
    await env.db
      .update(users)
      .set({ status: "active" })
      .where(eq(users.id, bp!.id))
    expect(
      await saveBirthdayPerson(env.db, {
        displayName: "X",
        username: "xx_x",
        now,
      }),
    ).toBe("claimed")
    expect(await seedingProgress(env.db, Date.now(), 0)).toBe(null)
  })
})
