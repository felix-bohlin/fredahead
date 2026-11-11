import { and, eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import {
  groupChats,
  groupMessages,
  notifications,
  subjects,
} from "../../src/lib/server/db/schema.ts"
import {
  addMembers,
  createGroup,
  deleteGroupMessage,
  groupsOf,
  groupThread,
  inGroupOf,
  leaveGroup,
  markGroupRead,
  renameGroup,
  sendGroupMessage,
  setGroupTyping,
} from "../../src/lib/server/services/groups.ts"
import { pulse } from "../../src/lib/server/services/notifications.ts"
import { react, reactorsFor } from "../../src/lib/server/services/reactions.ts"
import { freshDb } from "./d1.ts"
import { makeUser, stats } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

let clock = Date.UTC(2027, 3, 2, 12)
const tick = () => (clock += 1000)
const member = async (username?: string): Promise<Viewer> => ({
  id: await makeUser(env.db, username ? { username } : {}),
  role: "member",
  status: "active",
})
const say = async (from: Viewer, groupId: number, body: string) => {
  const sent = await sendGroupMessage(env.db, {
    sender: from,
    groupId,
    body,
    now: tick(),
  })
  if (!sent.ok) throw new Error(sent.problem)
  return sent.id
}

describe("group chats", () => {
  it("need a name and two others who are active members", async () => {
    const anna = await member()
    const erik = await member()
    const ghost = await makeUser(env.db, { status: "placeholder" })
    expect(
      await createGroup(env.db, {
        creator: anna,
        name: "Kalas",
        memberIds: [erik.id, ghost],
        now: tick(),
      }),
    ).toEqual({ ok: false, problem: "too_few" })
    expect(
      await createGroup(env.db, {
        creator: anna,
        name: "  ",
        memberIds: [erik.id, (await member()).id],
        now: tick(),
      }),
    ).toEqual({ ok: false, problem: "bad_name" })
  })

  it("start with a line, tell those added, and track unread per member", async () => {
    const anna = await member()
    const erik = await member()
    const cia = await member()
    const created = await createGroup(env.db, {
      creator: anna,
      name: "Tjejmiddag",
      memberIds: [erik.id, cia.id, erik.id],
      now: tick(),
    })
    if (!created.ok) throw new Error(created.problem)
    const id = created.id

    const start = await groupThread(env.db, { viewerId: erik.id, groupId: id })
    expect(start?.members.map((m) => m.userId).sort()).toEqual(
      [anna.id, erik.id, cia.id].sort(),
    )
    expect(start?.messages).toMatchObject([
      {
        kind: "created",
        senderId: anna.id,
        data: { userIds: [erik.id, cia.id] },
      },
    ])
    // Erik and Cia hear they were added; Anna doesn't.
    const told = await env.db
      .select({ to: notifications.recipientId })
      .from(notifications)
      .where(eq(notifications.kind, "group_added"))
    expect(told.map((n) => n.to).sort()).toEqual([erik.id, cia.id].sort())

    // Lines aren't unread; texts from others are.
    expect((await pulse(env.db, erik.id)).pmUnread).toBe(0)
    const hello = await say(anna, id, "Hej alla! @" + "nobody")
    expect((await pulse(env.db, erik.id)).pmUnread).toBe(1)
    expect((await pulse(env.db, anna.id)).pmUnread).toBe(0)
    expect((await groupsOf(env.db, erik.id))[0]).toMatchObject({
      name: "Tjejmiddag",
      members: 3,
      unread: true,
      lastFromMe: false,
    })

    // Read pointers: never past the end, never back.
    await markGroupRead(env.db, erik.id, id, hello + 999)
    expect((await pulse(env.db, erik.id)).pmUnread).toBe(1)
    await markGroupRead(env.db, erik.id, id, hello)
    expect((await pulse(env.db, erik.id)).pmUnread).toBe(0)
    await markGroupRead(env.db, erik.id, id, 1)
    const after = await groupThread(env.db, { viewerId: anna.id, groupId: id })
    expect(after?.members.find((m) => m.userId === erik.id)?.lastReadId).toBe(
      hello,
    )

    // Texts count as messages sent (points).
    expect((await stats(env.db, anna.id)).pmsSent).toBe(1)
  })

  it("is only for members: reading, writing and reacting", async () => {
    const anna = await member()
    const erik = await member()
    const cia = await member()
    const outsider = await member()
    const created = await createGroup(env.db, {
      creator: anna,
      name: "Hemligt",
      memberIds: [erik.id, cia.id],
      now: tick(),
    })
    if (!created.ok) throw new Error(created.problem)
    const text = await say(erik, created.id, "Psst")
    expect(
      await groupThread(env.db, { viewerId: outsider.id, groupId: created.id }),
    ).toBeNull()
    expect(
      await sendGroupMessage(env.db, {
        sender: outsider,
        groupId: created.id,
        body: "Hej?",
        now: tick(),
      }),
    ).toEqual({ ok: false, problem: "not_found" })
    expect(await inGroupOf(env.db, text, outsider.id)).toBeNull()
    expect(await inGroupOf(env.db, text, cia.id)).toBe(created.id)
    expect(
      await react(env.db, {
        viewer: outsider,
        subjectId: text,
        emoji: "heart",
        on: true,
        now: tick(),
      }),
    ).toBe("not_found")
    expect(
      await react(env.db, {
        viewer: cia,
        subjectId: text,
        emoji: "heart",
        on: true,
        now: tick(),
      }),
    ).toBe("done")
    // Who reacted is for members only too.
    expect((await reactorsFor(env.db, text, erik.id))?.groups).toHaveLength(1)
    expect(await reactorsFor(env.db, text, outsider.id)).toBeNull()
  })

  it("lets members add people, rename, mention and leave; the last one out removes it", async () => {
    const anna = await member("gr_anna")
    const erik = await member("gr_erik")
    const cia = await member("gr_cia")
    const dan = await member("gr_dan")
    const created = await createGroup(env.db, {
      creator: anna,
      name: "Resan",
      memberIds: [erik.id, cia.id],
      now: tick(),
    })
    if (!created.ok) throw new Error(created.problem)
    const id = created.id

    // Adding: only newcomers count.
    expect(
      await addMembers(env.db, {
        viewer: erik,
        groupId: id,
        userIds: [cia.id],
        now: tick(),
      }),
    ).toEqual({ ok: false, problem: "none" })
    expect(
      await addMembers(env.db, {
        viewer: erik,
        groupId: id,
        userIds: [cia.id, dan.id],
        now: tick(),
      }),
    ).toEqual({ ok: true, added: 1 })

    expect(
      await renameGroup(env.db, {
        viewer: cia,
        groupId: id,
        name: "Resan 2027",
        now: tick(),
      }),
    ).toEqual({ ok: true })

    // A mention notifies a member, not someone outside the group.
    const outsider = await member("gr_out")
    const text = await say(anna, id, "@gr_dan och @gr_out, kolla!")
    const mentioned = await env.db
      .select({ to: notifications.recipientId })
      .from(notifications)
      .where(
        and(
          eq(notifications.kind, "mention"),
          eq(notifications.subjectId, text),
        ),
      )
    expect(mentioned.map((n) => n.to)).toEqual([dan.id])
    expect(outsider.id).not.toBe(dan.id)

    const thread = await groupThread(env.db, { viewerId: dan.id, groupId: id })
    expect(thread?.group.name).toBe("Resan 2027")
    expect(thread?.messages.map((m) => m.kind)).toEqual([
      "created",
      "added",
      "renamed",
      "text",
    ])
    expect(thread?.names[dan.id]?.displayName).toBeTruthy()

    // Only the sender (or an admin) deletes a text; the last text moves back.
    expect(await deleteGroupMessage(env.db, erik, text)).toBe("not_allowed")
    expect(await deleteGroupMessage(env.db, anna, text)).toEqual({
      groupId: id,
    })
    const [group] = await env.db
      .select({ last: groupChats.lastMessageId })
      .from(groupChats)
      .where(eq(groupChats.id, id))
    expect(group.last).toBeNull()

    // Leaving leaves a line; the last one out takes the group with them.
    expect(
      await leaveGroup(env.db, { viewer: erik, groupId: id, now: tick() }),
    ).toBe("left")
    for (const who of [cia, dan])
      expect(
        await leaveGroup(env.db, { viewer: who, groupId: id, now: tick() }),
      ).toBe("left")
    const lines = await env.db
      .select({ id: groupMessages.id })
      .from(groupMessages)
      .where(eq(groupMessages.groupId, id))
    expect(
      await leaveGroup(env.db, { viewer: anna, groupId: id, now: tick() }),
    ).toBe("deleted")
    expect(
      await env.db.select().from(groupChats).where(eq(groupChats.id, id)),
    ).toEqual([])
    // Its messages' subjects went with it (trigger).
    for (const line of lines)
      expect(
        await env.db.select().from(subjects).where(eq(subjects.id, line.id)),
      ).toEqual([])
  })
})

describe("typing and unread counts in groups", () => {
  it("counts unread texts (not lines) and shows when anyone else is typing", async () => {
    const anna = await member()
    const erik = await member()
    const cia = await member()
    const created = await createGroup(env.db, {
      creator: anna,
      name: "Skrivklubben",
      memberIds: [erik.id, cia.id],
      now: tick(),
    })
    if (!created.ok) throw new Error(created.problem)
    const id = created.id
    await say(anna, id, "Hej!")
    await say(cia, id, "Tjena!")

    const row = async (viewer: Viewer, now = clock) =>
      (await groupsOf(env.db, viewer.id, now)).find((group) => group.id === id)!
    // Erik: two texts unread (the "created" line doesn't count).
    expect((await row(erik)).unreadCount).toBe(2)
    expect((await row(cia)).unreadCount).toBe(0)

    await setGroupTyping(env.db, erik.id, id, clock + 9_000)
    expect((await row(anna)).typing).toBe(true)
    expect((await row(erik)).typing).toBe(false)
    expect((await row(anna, clock + 9_000)).typing).toBe(false)
    const thread = await groupThread(env.db, { viewerId: anna.id, groupId: id })
    expect(thread?.members.find((m) => m.userId === erik.id)?.typingUntil).toBe(
      clock + 9_000,
    )

    // Sending stops it, and reads everything before it.
    await say(erik, id, "Här!")
    expect((await row(anna)).typing).toBe(false)
    expect((await row(erik)).unreadCount).toBe(0)
    // Anna: Cia's and Erik's, after her own.
    expect((await row(anna)).unreadCount).toBe(2)
  })
})
