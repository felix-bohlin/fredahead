import { and, eq, ne } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import {
  credentials,
  friendships,
  groupChats,
  groupMembers,
  posts,
  sessions,
  subjects,
  users,
} from "../../src/lib/server/db/schema.ts"
import {
  deleteAccount,
  exportAccount,
  goneUsername,
} from "../../src/lib/server/services/account.ts"
import {
  createGroup,
  sendGroupMessage,
} from "../../src/lib/server/services/groups.ts"
import { sendMessage } from "../../src/lib/server/services/messages.ts"
import { freshDb } from "./d1.ts"
import {
  makeComment,
  makePost,
  makeUser,
  react,
  stats,
  subject,
} from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

let clock = Date.UTC(2027, 4, 1, 12)
const tick = () => (clock += 1000)
const viewer = (id: number, role: "member" | "admin" = "member"): Viewer => ({
  id,
  role,
  status: "active",
})

async function befriend(a: number, b: number) {
  await env.db.insert(friendships).values({
    userLow: Math.min(a, b),
    userHigh: Math.max(a, b),
    createdAt: tick(),
  })
}

async function login(userId: number) {
  await env.db.insert(credentials).values({
    id: `cred-${userId}`,
    userId,
    publicKey: "x",
    counter: 0,
    createdAt: tick(),
  })
  await env.db.insert(sessions).values({
    id: `sess-${userId}`,
    userId,
    createdVia: "passkey",
    createdAt: tick(),
    expiresAt: tick() + 86_400_000,
  })
}

describe("your data", () => {
  it("exports what you made, private conversations from both sides", async () => {
    const anna = await makeUser(env.db, {
      username: "ex_anna",
      displayName: "Anna Export",
    })
    const bo = await makeUser(env.db, {
      username: "ex_bo",
      displayName: "Bo Export",
    })
    const post = await makePost(env.db, anna)
    await makePost(env.db, anna, { wallOwnerId: bo })
    await makeComment(env.db, post, anna)
    await react(env.db, post, bo, "heart")
    await befriend(anna, bo)
    await sendMessage(env.db, {
      sender: viewer(anna),
      toId: bo,
      body: "Hej Bo",
      now: tick(),
    })
    await sendMessage(env.db, {
      sender: viewer(bo),
      toId: anna,
      body: "Hej Anna",
      now: tick(),
    })

    const data = await exportAccount(env.db, anna, "https://fredahead.party")
    expect(data).toMatchObject({
      format: "fredahead-export/1",
      profile: { username: "ex_anna", displayName: "Anna Export" },
      friends: [{ username: "ex_bo" }],
    })
    expect(data!.posts.map((p) => p.onWallOf)).toEqual([null, "Bo Export"])
    expect(data!.comments).toHaveLength(1)
    expect(
      data!.privateMessages.map((m) => [m.with, m.fromMe, m.body]),
    ).toEqual([
      ["Bo Export", true, "Hej Bo"],
      ["Bo Export", false, "Hej Anna"],
    ])
    // Bo's reaction is Bo's, not Anna's.
    expect(data!.reactions).toEqual([])
  })
})

describe("deleting your account", () => {
  it("keeps the last admin, and needs an active account", async () => {
    // A fresh admin, alone: someone has to run the site.
    const admins = await env.db
      .select()
      .from(users)
      .where(eq(users.role, "admin"))
    expect(admins).toEqual([])
    const solo = await makeUser(env.db, { role: "admin" })
    expect(
      await deleteAccount(env.db, viewer(solo, "admin"), {
        eraseContent: false,
      }),
    ).toEqual({
      ok: false,
      problem: "last_admin",
    })
    expect(
      await deleteAccount(
        env.db,
        { id: solo, role: "member", status: "deleted" },
        { eraseContent: false },
      ),
    ).toEqual({ ok: false, problem: "not_allowed" })
  })

  it("removes what identifies you and every way in; content stays unless erased", async () => {
    const cia = await makeUser(env.db, {
      username: "del_cia",
      displayName: "Cia Raderas",
      presentation: "Hej!",
      statusText: "glad",
      birthdayDay: 3,
      birthdayMonth: 5,
    })
    const dan = await makeUser(env.db, { username: "del_dan" })
    const eva = await makeUser(env.db, { username: "del_eva" })
    await login(cia)
    await befriend(cia, dan)
    await env.db
      .update(users)
      .set({ bestFriendId: dan })
      .where(eq(users.id, cia))
    await env.db
      .update(users)
      .set({ bestFriendId: cia })
      .where(eq(users.id, dan))
    const post = await makePost(env.db, cia)
    await react(env.db, post, dan)
    // A group that would be left with only her, and one that goes on.
    const solo = await createGroup(env.db, {
      creator: viewer(cia),
      name: "Bara jag snart",
      memberIds: [dan, eva],
      now: tick(),
    })
    if (!solo.ok) throw new Error(solo.problem)
    await env.db
      .delete(groupMembers)
      .where(
        and(eq(groupMembers.groupId, solo.id), ne(groupMembers.userId, cia)),
      )

    expect(
      await deleteAccount(env.db, viewer(cia), { eraseContent: false }),
    ).toEqual({ ok: true })
    const [after] = await env.db.select().from(users).where(eq(users.id, cia))
    expect(after).toMatchObject({
      status: "deleted",
      username: goneUsername(cia),
      displayName: "Före detta medlem",
      presentation: null,
      statusText: null,
      birthdayDay: null,
      bestFriendId: null,
    })
    expect(
      await env.db
        .select()
        .from(credentials)
        .where(eq(credentials.userId, cia)),
    ).toEqual([])
    expect(
      await env.db.select().from(sessions).where(eq(sessions.userId, cia)),
    ).toEqual([])
    const [danAfter] = await env.db
      .select()
      .from(users)
      .where(eq(users.id, dan))
    expect(danAfter.bestFriendId).toBeNull()
    expect((await stats(env.db, dan)).friends).toBe(0)
    // The post stays (signed "Före detta medlem" by the pages).
    expect(await subject(env.db, post)).toBeTruthy()
    expect(
      await env.db.select().from(groupChats).where(eq(groupChats.id, solo.id)),
    ).toEqual([])
  })

  it("can erase everything you made, too", async () => {
    const fia = await makeUser(env.db, { username: "del_fia" })
    const gus = await makeUser(env.db, { username: "del_gus" })
    const hen = await makeUser(env.db, { username: "del_hen" })
    const mine = await makePost(env.db, fia)
    const theirs = await makePost(env.db, gus)
    const comment = await makeComment(env.db, theirs, fia)
    await react(env.db, theirs, fia, "heart")
    const group = await createGroup(env.db, {
      creator: viewer(gus),
      name: "Gänget",
      memberIds: [fia, hen],
      now: tick(),
    })
    if (!group.ok) throw new Error(group.problem)
    const said = await sendGroupMessage(env.db, {
      sender: viewer(fia),
      groupId: group.id,
      body: "Hej gänget",
      now: tick(),
    })
    if (!said.ok) throw new Error(said.problem)

    expect(
      await deleteAccount(env.db, viewer(fia), { eraseContent: true }),
    ).toEqual({ ok: true })
    for (const id of [mine, comment, said.id])
      expect(await subject(env.db, id)).toBeUndefined()
    // Other people's things stay, with counts put right by the triggers.
    expect(await subject(env.db, theirs)).toMatchObject({
      reactionCounts: {},
      commentCount: 0,
    })
    expect(
      await env.db.select().from(posts).where(eq(posts.id, theirs)),
    ).toHaveLength(1)
    expect(
      await env.db.select().from(subjects).where(eq(subjects.ownerId, fia)),
    ).toEqual([])
  })
})
