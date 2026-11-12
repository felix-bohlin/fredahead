import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import {
  deleteMessage,
  inbox,
  inConversationOf,
  markThreadRead,
  sendKnuff,
  sendMessage,
  setTyping,
  thread,
  unreadConversations,
} from "../../src/lib/server/services/messages.ts"
import { react, reactorsFor } from "../../src/lib/server/services/reactions.ts"
import { freshDb } from "./d1.ts"
import { makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

let clock = Date.UTC(2026, 10, 28, 12)
const tick = () => (clock += 1000)
const member = async (): Promise<Viewer> => ({
  id: await makeUser(env.db),
  role: "member",
  status: "active",
})
const send = async (from: Viewer, to: Viewer, body: string) => {
  const sent = await sendMessage(env.db, {
    sender: from,
    toId: to.id,
    body,
    now: tick(),
  })
  if (!sent.ok) throw new Error(sent.problem)
  return sent.id
}

describe("private messages", () => {
  it("opens one conversation per pair, keeps order, and tracks unread and seen", async () => {
    const anna = await member()
    const erik = await member()
    const first = await send(anna, erik, "Hej Erik!")
    await send(erik, anna, "Hej Anna!")
    const third = await send(anna, erik, "Kommer du på lördag?")

    const annas = await thread(env.db, { viewerId: anna.id, otherId: erik.id })
    expect(annas.messages.map((m) => m.body)).toEqual([
      "Hej Erik!",
      "Hej Anna!",
      "Kommer du på lördag?",
    ])
    expect(
      (await thread(env.db, { viewerId: erik.id, otherId: anna.id }))
        .conversation?.id,
    ).toBe(annas.conversation?.id)

    // Erik has unread; Anna doesn't (her own message is last).
    expect(await unreadConversations(env.db, erik.id)).toBe(1)
    expect(await unreadConversations(env.db, anna.id)).toBe(0)
    const [eriksRow] = await inbox(env.db, erik.id)
    expect(eriksRow).toMatchObject({
      unread: true,
      lastFromMe: false,
      lastBody: "Kommer du på lördag?",
    })

    // Reading only moves forward, and only up to what exists.
    await markThreadRead(env.db, erik.id, anna.id, first)
    expect(await unreadConversations(env.db, erik.id)).toBe(1)
    await markThreadRead(env.db, erik.id, anna.id, third + 999)
    expect(await unreadConversations(env.db, erik.id)).toBe(1)
    await markThreadRead(env.db, erik.id, anna.id, third)
    expect(await unreadConversations(env.db, erik.id)).toBe(0)
    await markThreadRead(env.db, erik.id, anna.id, first)
    expect(await unreadConversations(env.db, erik.id)).toBe(0)
    expect((await inbox(env.db, anna.id))[0]).toMatchObject({
      unread: false,
      lastFromMe: true,
    })
  })

  it("refuses empty messages, yourself and placeholders", async () => {
    const anna = await member()
    const placeholder = await makeUser(env.db, { status: "placeholder" })
    expect(
      await sendMessage(env.db, {
        sender: anna,
        toId: anna.id,
        body: "Hej",
        now: tick(),
      }),
    ).toEqual({
      ok: false,
      problem: "not_found",
    })
    expect(
      await sendMessage(env.db, {
        sender: anna,
        toId: placeholder,
        body: "Hej",
        now: tick(),
      }),
    ).toEqual({
      ok: false,
      problem: "not_found",
    })
    const erik = await member()
    expect(
      await sendMessage(env.db, {
        sender: anna,
        toId: erik.id,
        body: "  ",
        now: tick(),
      }),
    ).toEqual({
      ok: false,
      problem: "empty",
    })
    expect(await inbox(env.db, anna.id)).toEqual([])
  })

  it("lets only the two react, and senders delete their own", async () => {
    const anna = await member()
    const erik = await member()
    const olle = await member()
    const id = await send(anna, erik, "Hemligt 🤫")
    expect(await inConversationOf(env.db, id, erik.id)).toBe(true)
    expect(await inConversationOf(env.db, id, olle.id)).toBe(false)
    expect(
      await react(env.db, {
        viewer: erik,
        subjectId: id,
        emoji: "heart",
        on: true,
        now: tick(),
      }),
    ).toBe("done")
    expect(
      await react(env.db, {
        viewer: olle,
        subjectId: id,
        emoji: "heart",
        on: true,
        now: tick(),
      }),
    ).toBe("not_found")
    // Who reacted is for the two as well.
    const seen = await reactorsFor(env.db, id, anna.id)
    expect(
      seen?.groups.map((group) => [group.id, group.people.length]),
    ).toEqual([["heart", 1]])
    expect(await reactorsFor(env.db, id, olle.id)).toBeNull()
    expect(await deleteMessage(env.db, erik, id)).toBe("not_allowed")
    expect(await deleteMessage(env.db, anna, id)).toBe("deleted")
    expect(
      (await thread(env.db, { viewerId: anna.id, otherId: erik.id })).messages,
    ).toEqual([])
    // No phantom unread for Erik, and the empty conversation leaves the inbox.
    expect(await unreadConversations(env.db, erik.id)).toBe(0)
    expect(await inbox(env.db, erik.id)).toEqual([])
  })
})

describe("typing and unread counts", () => {
  it("counts unread messages per conversation and shows who's typing until they send", async () => {
    const anna = await member()
    const erik = await member()
    await send(anna, erik, "Ett")
    await send(anna, erik, "Två")
    const third = await send(anna, erik, "Tre")

    // Fresh members: each has just this one conversation.
    const row = async (viewer: Viewer, now = clock) =>
      (await inbox(env.db, viewer.id, now))[0]
    expect((await row(erik)).unreadCount).toBe(3)
    expect((await row(anna)).unreadCount).toBe(0)
    await markThreadRead(env.db, erik.id, anna.id, third - 1)
    expect((await row(erik)).unreadCount).toBe(1)

    // Erik types: Anna sees it until it runs out, or until he sends.
    await setTyping(env.db, erik.id, anna.id, clock + 9_000)
    expect((await row(anna, clock)).typing).toBe(true)
    expect((await row(erik, clock)).typing).toBe(false)
    expect((await row(anna, clock + 9_000)).typing).toBe(false)
    await send(erik, anna, "Fyra")
    expect((await row(anna, clock)).typing).toBe(false)
    expect((await row(erik)).unreadCount).toBe(0)
    expect((await row(anna)).unreadCount).toBe(1)
  })
})

describe("Knuff", () => {
  it("needs a conversation, waits out the cooldown, and shows as a line that isn't a message", async () => {
    const anna = await member()
    const erik = await member()
    const knuff = (from: Viewer, to: Viewer, now: number) =>
      sendKnuff(env.db, {
        viewer: from,
        otherId: to.id,
        otherActive: true,
        now,
      })

    expect(await knuff(anna, erik, tick())).toBe("no_chat")
    const hello = await send(anna, erik, "Hallå?")
    await markThreadRead(env.db, erik.id, anna.id, hello)

    expect(await knuff(anna, erik, tick())).toBe("sent")
    expect(await knuff(anna, erik, tick())).toBe("too_soon")
    clock += 30_000
    expect(await knuff(anna, erik, tick())).toBe("sent")
    const reply = await send(erik, anna, "Ja ja, jag är här!")

    // Both lines, between the first message and the reply.
    const eriks = await thread(env.db, { viewerId: erik.id, otherId: anna.id })
    expect(eriks.knuffs).toHaveLength(2)
    expect(eriks.knuffs.every((one) => one.senderId === anna.id)).toBe(true)
    expect(eriks.knuffs[0].id).toBeGreaterThan(hello)
    expect(eriks.knuffs[1].id).toBeLessThan(reply)

    // Not a message: the inbox shows the reply, and Erik has nothing unread.
    const [row] = await inbox(env.db, erik.id)
    expect(row.lastBody).toBe("Ja ja, jag är här!")
    expect(await unreadConversations(env.db, erik.id)).toBe(0)
  })

  it("can't nudge someone who isn't an active member", async () => {
    const anna = await member()
    const gone = await member()
    await send(anna, gone, "Hej")
    expect(
      await sendKnuff(env.db, {
        viewer: anna,
        otherId: gone.id,
        otherActive: false,
        now: tick(),
      }),
    ).toBe("not_allowed")
  })
})
