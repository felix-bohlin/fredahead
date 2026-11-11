/**
 * The inbox as people see it: private conversations and group chats in one
 * list, newest first. Shared by the chat view and the header's messages popover.
 */
import { and, eq, ne } from "drizzle-orm"
import type { Db } from "../db/client.ts"
import { users } from "../db/schema.ts"
import { groupsOf, groupThread } from "./groups.ts"
import { inbox, thread } from "./messages.ts"
import { profileByUsername } from "./profiles.ts"

export async function conversations(db: Db, userId: number) {
  const [pms, groups] = await Promise.all([
    inbox(db, userId),
    groupsOf(db, userId),
  ])
  return [
    ...pms.map((c) => ({ type: "pm" as const, ...c })),
    ...groups.map((g) => ({ type: "group" as const, ...g })),
  ].sort((a, b) => b.updatedAt - a.updatedAt)
}

export type Conversation = Awaited<ReturnType<typeof conversations>>[number]

/** How many messages a peek shows; the whole thread is a click away. */
export const PEEK_SIZE = 20

/**
 * The latest few messages of one conversation, for reading in the popover.
 * Text only (group "joined/left" lines stay on the full page). Null when
 * it isn't the viewer's to read.
 */
export async function peek(
  db: Db,
  viewerId: number,
  target: { with: string } | { group: number },
) {
  if ("group" in target) {
    const result = await groupThread(db, {
      viewerId,
      groupId: target.group,
    })
    if (!result) return null
    const me = result.members.find((member) => member.userId === viewerId)!
    const newest = result.messages.at(-1)?.id ?? 0
    return {
      title: result.group.name,
      href: `/groups/${result.group.id}`,
      avatarKey: null,
      canSend: true,
      unreadUpTo: newest > me.lastReadId ? newest : null,
      messages: result.messages
        .filter((message) => message.kind === "text")
        .slice(-PEEK_SIZE)
        .map((message) => ({
          id: message.id,
          body: message.body ?? "",
          createdAt: message.createdAt,
          fromMe: message.senderId === viewerId,
          author: message.senderStatus === "active" ? message.senderName : null,
        })),
    }
  }
  const other = await profileByUsername(db, target.with)
  if (!other || other.id === viewerId) return null
  const { conversation, messages } = await thread(db, {
    viewerId,
    otherId: other.id,
  })
  return {
    title: other.displayName,
    href: `/messages/${other.username}`,
    avatarKey: other.avatarKey,
    canSend: other.status === "active",
    unreadUpTo:
      conversation &&
      conversation.lastSenderId === other.id &&
      conversation.lastMessageId !== null
        ? conversation.lastMessageId
        : null,
    messages: messages.slice(-PEEK_SIZE).map((message) => ({
      id: message.id,
      body: message.body,
      createdAt: message.createdAt,
      fromMe: message.senderId === viewerId,
      author: message.senderId === viewerId ? null : other.displayName,
    })),
  }
}

export type Peek = NonNullable<Awaited<ReturnType<typeof peek>>>

/** Who a new chat can be with: every other active member, by name. */
export function chatPeople(db: Db, viewerId: number) {
  return db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      avatarKey: users.avatarKey,
    })
    .from(users)
    .where(and(eq(users.status, "active"), ne(users.id, viewerId)))
    .orderBy(users.displayName)
}
