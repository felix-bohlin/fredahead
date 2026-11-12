import { error, fail } from "@sveltejs/kit"
import {
  isFreshKnuff,
  isTyping,
  knuffsOf,
  otherTypingUntil,
  readPointerOf,
  seenByOther,
  TYPING_MS,
} from "#lib/domain/messages.ts"
import { db } from "#lib/server/db/index.ts"
import {
  deleteMessage,
  markThreadRead,
  sendKnuff,
  sendMessage,
  setTyping,
  thread,
} from "#lib/server/services/messages.ts"
import { profileByUsername } from "#lib/server/services/profiles.ts"
import { myReactions } from "#lib/server/services/reactions.ts"
import type { Actions, PageServerLoad } from "./$types"

async function otherOf(username: string, viewerId: number) {
  const other = await profileByUsername(db(), username)
  if (!other || other.id === viewerId) error(404)
  return other
}

export const load: PageServerLoad = async ({
  params,
  locals,
  url,
  depends,
}) => {
  depends("pm:thread", "chat:poll")
  const me = locals.user!
  const other = await otherOf(params.username, me.id)
  const before = Number(url.searchParams.get("before")) || undefined
  const { conversation, messages, more, knuffs } = await thread(db(), {
    viewerId: me.id,
    otherId: other.id,
    before,
  })
  const mine = await myReactions(
    db(),
    me.id,
    messages.map((message) => message.id),
  )
  const lastMine = [...messages]
    .reverse()
    .find((message) => message.senderId === me.id)
  const now = Date.now()
  return {
    now,
    /** Who's typing right now (a name each, like a group's). */
    typing:
      conversation && isTyping(otherTypingUntil(conversation, me.id), now)
        ? [other.displayName]
        : [],
    /** Their latest Knuff while it's fresh (the page shakes once per Knuff). */
    knuff:
      conversation && isFreshKnuff(knuffsOf(conversation, me.id).theirs, now)
        ? knuffsOf(conversation, me.id).theirs
        : null,
    /** Where my reading stopped, for the "new messages" line. */
    readUpTo: conversation ? readPointerOf(conversation, me.id) : 0,
    other: {
      id: other.id,
      username: other.username,
      displayName: other.displayName,
      avatarKey: other.avatarKey,
      canReceive: other.status === "active",
    },
    messages: messages.map((message) => ({
      ...message,
      fromMe: message.senderId === me.id,
      mine: mine.get(message.id) ?? [],
      reactionCounts: message.reactionCounts ?? {},
    })),
    more,
    /** Knuff lines in this page of the thread, oldest first. */
    knuffs: knuffs.map((knuff) => ({
      id: knuff.id,
      fromMe: knuff.senderId === me.id,
      createdAt: knuff.createdAt,
    })),
    seenId:
      conversation && lastMine && seenByOther(conversation, me.id, lastMine.id)
        ? lastMine.id
        : null,
    /** The newest message from them, to mark read once shown. */
    unreadUpTo:
      conversation &&
      conversation.lastSenderId === other.id &&
      conversation.lastMessageId !== null
        ? conversation.lastMessageId
        : null,
  }
}

export const actions: Actions = {
  send: async ({ params, locals, request }) => {
    const other = await otherOf(params.username, locals.user!.id)
    const body = String((await request.formData()).get("body") ?? "")
    const result = await sendMessage(db(), {
      sender: locals.user!,
      toId: other.id,
      body,
      now: Date.now(),
    })
    if (!result.ok) return fail(400, { problem: result.problem, body })
    return { sent: result.id }
  },
  read: async ({ params, locals, request }) => {
    const other = await otherOf(params.username, locals.user!.id)
    const upTo = Number((await request.formData()).get("upTo"))
    if (Number.isSafeInteger(upTo) && upTo > 0)
      await markThreadRead(db(), locals.user!.id, other.id, upTo)
    return { read: true }
  },
  typing: async ({ params, locals, request }) => {
    const other = await otherOf(params.username, locals.user!.id)
    const on = (await request.formData()).get("on") === "1"
    await setTyping(
      db(),
      locals.user!.id,
      other.id,
      on ? Date.now() + TYPING_MS : 0,
    )
    return { typing: on }
  },
  knuff: async ({ params, locals }) => {
    const other = await otherOf(params.username, locals.user!.id)
    const result = await sendKnuff(db(), {
      viewer: locals.user!,
      otherId: other.id,
      otherActive: other.status === "active",
      now: Date.now(),
    })
    if (result === "not_allowed") error(403)
    if (result !== "sent") return fail(409, { knuffProblem: result })
    return { knuff: true }
  },
  delete: async ({ locals, request }) => {
    const id = Number((await request.formData()).get("id"))
    const result = await deleteMessage(db(), locals.user!, id)
    if (result === "not_found") error(404)
    if (result === "not_allowed") error(403)
    return { deleted: true }
  },
}
