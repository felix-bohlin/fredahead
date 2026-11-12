import { error, fail, redirect } from "@sveltejs/kit"
import { parseMemberIds, seenBy } from "#lib/domain/groups.ts"
import { isTyping, TYPING_MS } from "#lib/domain/messages.ts"
import { db } from "#lib/server/db/index.ts"
import {
  addableMembers,
  addMembers,
  deleteGroupMessage,
  groupThread,
  leaveGroup,
  markGroupRead,
  renameGroup,
  sendGroupMessage,
  setGroupTyping,
} from "#lib/server/services/groups.ts"
import { myReactions } from "#lib/server/services/reactions.ts"
import type { Actions, PageServerLoad } from "./$types"

function groupId(raw: string) {
  const id = Number(raw)
  if (!Number.isSafeInteger(id) || id <= 0) error(404)
  return id
}

export const load: PageServerLoad = async ({
  params,
  locals,
  url,
  depends,
}) => {
  depends("group:thread", "chat:poll")
  const me = locals.user!
  const id = groupId(params.id)
  const before = Number(url.searchParams.get("before")) || undefined
  const result = await groupThread(db(), {
    viewerId: me.id,
    groupId: id,
    before,
  })
  // Not a member (or no such group): it doesn't exist, as far as you know.
  if (!result) error(404)
  const texts = result.messages.filter((message) => message.kind === "text")
  const [mine, addable] = await Promise.all([
    myReactions(
      db(),
      me.id,
      texts.map((message) => message.id),
    ),
    addableMembers(db(), id),
  ])
  const myRow = result.members.find((member) => member.userId === me.id)!
  const lastMine = [...texts]
    .reverse()
    .find((message) => message.senderId === me.id)
  const newest = result.messages.at(-1)?.id ?? 0
  const now = Date.now()
  return {
    now,
    group: { id: result.group.id, name: result.group.name },
    /** Who else is typing right now. */
    typing: result.members
      .filter(
        (member) =>
          member.userId !== me.id &&
          member.status === "active" &&
          isTyping(member.typingUntil, now),
      )
      .map((member) => member.displayName),
    /** Where my reading stopped, for the "new messages" line. */
    readUpTo: myRow.lastReadId,
    members: result.members.map((member) => ({
      id: member.userId,
      username: member.username,
      displayName: member.displayName,
      avatarKey: member.avatarKey,
      active: member.status === "active",
    })),
    names: result.names,
    messages: result.messages.map((message) => ({
      id: message.id,
      kind: message.kind,
      body: message.body,
      data: message.data,
      createdAt: message.createdAt,
      fromMe: message.senderId === me.id,
      sender: {
        id: message.senderId,
        username: message.senderUsername,
        displayName: message.senderName,
        active: message.senderStatus === "active",
        avatarKey: message.senderAvatar,
      },
      mine: mine.get(message.id) ?? [],
      reactionCounts: message.reactionCounts ?? {},
    })),
    more: result.more,
    /** Who has seen my latest message (first names are enough). */
    seen: lastMine
      ? {
          id: lastMine.id,
          by: seenBy(result.members, me.id, lastMine.id).map(
            (member) => member.displayName,
          ),
        }
      : null,
    unreadUpTo: !before && newest > myRow.lastReadId ? newest : null,
    addable: addable.map((person) => ({
      id: person.id,
      displayName: person.displayName,
      avatarKey: person.avatarKey,
    })),
  }
}

export const actions: Actions = {
  send: async ({ params, locals, request }) => {
    const body = String((await request.formData()).get("body") ?? "")
    const result = await sendGroupMessage(db(), {
      sender: locals.user!,
      groupId: groupId(params.id),
      body,
      now: Date.now(),
    })
    if (!result.ok) {
      if (result.problem === "not_found") error(404)
      return fail(400, { problem: result.problem, body })
    }
    return { sent: result.id }
  },
  read: async ({ params, locals, request }) => {
    const upTo = Number((await request.formData()).get("upTo"))
    if (Number.isSafeInteger(upTo) && upTo > 0)
      await markGroupRead(db(), locals.user!.id, groupId(params.id), upTo)
    return { read: true }
  },
  typing: async ({ params, locals, request }) => {
    const on = (await request.formData()).get("on") === "1"
    await setGroupTyping(
      db(),
      locals.user!.id,
      groupId(params.id),
      on ? Date.now() + TYPING_MS : 0,
    )
    return { typing: on }
  },
  delete: async ({ locals, request }) => {
    const id = Number((await request.formData()).get("id"))
    const result = await deleteGroupMessage(db(), locals.user!, id)
    if (result === "not_found") error(404)
    if (result === "not_allowed") error(403)
    return { deleted: true }
  },
  rename: async ({ params, locals, request }) => {
    const name = String((await request.formData()).get("name") ?? "")
    const result = await renameGroup(db(), {
      viewer: locals.user!,
      groupId: groupId(params.id),
      name,
      now: Date.now(),
    })
    if (!result.ok) {
      if (result.problem === "not_found") error(404)
      return fail(400, { problem: result.problem, name })
    }
    return { renamed: true }
  },
  add: async ({ params, locals, request }) => {
    const ids = parseMemberIds(
      (await request.formData()).getAll("member"),
      locals.user!.id,
    )
    const result = await addMembers(db(), {
      viewer: locals.user!,
      groupId: groupId(params.id),
      userIds: ids,
      now: Date.now(),
    })
    if (!result.ok) {
      if (result.problem === "not_found") error(404)
      return fail(400, { problem: result.problem })
    }
    return { added: result.added }
  },
  leave: async ({ params, locals }) => {
    const result = await leaveGroup(db(), {
      viewer: locals.user!,
      groupId: groupId(params.id),
      now: Date.now(),
    })
    if (result === "not_found") error(404)
    redirect(303, "/messages")
  },
}
