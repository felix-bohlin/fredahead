/**
 * Private messages, one conversation per pair (rules in domain/messages.ts).
 * Messages are subjects, so they take reactions (only from the two people
 * in the conversation; see reactions.ts).
 */
import { and, desc, eq, gt, lt, or, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import { friendPair } from "#lib/domain/friends.ts"
import { newId } from "#lib/domain/ids.ts"
import {
  checkMessage,
  isTyping,
  isUnread,
  KNUFF_COOLDOWN_MS,
  THREAD_PAGE,
} from "#lib/domain/messages.ts"
import { isActive, type Viewer } from "#lib/domain/permissions.ts"
import type { Db } from "../db/client.ts"
import {
  pmConversations,
  pmKnuffs,
  pmMessages,
  subjects,
  users,
} from "../db/schema.ts"
import { wantPush } from "../push/queue.ts"

const other = alias(users, "other")

async function conversationOf(db: Db, a: number, b: number) {
  const pair = friendPair(a, b)
  const [row] = await db
    .select()
    .from(pmConversations)
    .where(
      and(
        eq(pmConversations.userLow, pair.userLow),
        eq(pmConversations.userHigh, pair.userHigh),
      ),
    )
  return row ?? null
}

export async function sendMessage(
  db: Db,
  input: { sender: Viewer; toId: number; body: string; now: number },
): Promise<
  | { ok: true; id: number }
  | { ok: false; problem: "empty" | "too_long" | "not_allowed" | "not_found" }
> {
  const { sender, toId, now } = input
  if (!isActive(sender)) return { ok: false, problem: "not_allowed" }
  if (toId === sender.id) return { ok: false, problem: "not_found" }
  const checked = checkMessage(input.body)
  if (!checked.ok) return checked
  const [recipient] = await db
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, toId))
  if (!recipient || recipient.status !== "active")
    return { ok: false, problem: "not_found" }

  const pair = friendPair(sender.id, toId)
  let conversation = await conversationOf(db, sender.id, toId)
  if (!conversation) {
    await db
      .insert(pmConversations)
      .values({ id: newId(now), ...pair, updatedAt: now })
      .onConflictDoNothing()
    conversation = await conversationOf(db, sender.id, toId)
    if (!conversation) throw new Error("Couldn't open the conversation")
  }
  const id = newId(now)
  const mine =
    sender.id === pair.userLow
      ? { lowLastReadId: id, lowTypingUntil: 0 }
      : { highLastReadId: id, highTypingUntil: 0 }
  await db.batch([
    db
      .insert(subjects)
      .values({ id, kind: "message", ownerId: sender.id, createdAt: now }),
    db.insert(pmMessages).values({
      id,
      conversationId: conversation.id,
      senderId: sender.id,
      body: checked.body,
      createdAt: now,
    }),
    // The sender has obviously read their own message, and stopped typing.
    db
      .update(pmConversations)
      .set({
        lastMessageId: id,
        lastSenderId: sender.id,
        updatedAt: now,
        ...mine,
      })
      .where(eq(pmConversations.id, conversation.id)),
  ])
  wantPush([toId])
  return { ok: true, id }
}

/**
 * The inbox: newest conversation first, with the last message, unread state
 * (and how many unread), and whether the other person is typing.
 */
export async function inbox(db: Db, userId: number, now = Date.now()) {
  const last = alias(pmMessages, "last")
  const rows = await db
    .select({
      id: pmConversations.id,
      userLow: pmConversations.userLow,
      userHigh: pmConversations.userHigh,
      lastMessageId: pmConversations.lastMessageId,
      lastSenderId: pmConversations.lastSenderId,
      lowLastReadId: pmConversations.lowLastReadId,
      highLastReadId: pmConversations.highLastReadId,
      otherTypingUntil: sql<number>`CASE WHEN ${pmConversations.userLow} = ${userId} THEN ${pmConversations.highTypingUntil} ELSE ${pmConversations.lowTypingUntil} END`,
      unreadCount: sql<number>`(SELECT count(*) FROM pm_messages m
        WHERE m.conversation_id = ${pmConversations.id} AND m.sender_id <> ${userId}
          AND m.id > CASE WHEN ${pmConversations.userLow} = ${userId} THEN ${pmConversations.lowLastReadId} ELSE ${pmConversations.highLastReadId} END)`,
      updatedAt: pmConversations.updatedAt,
      otherUsername: other.username,
      otherName: other.displayName,
      otherStatus: other.status,
      otherAvatar: other.avatarKey,
      lastBody: last.body,
    })
    .from(pmConversations)
    .innerJoin(
      other,
      sql`${other.id} = CASE WHEN ${pmConversations.userLow} = ${userId} THEN ${pmConversations.userHigh} ELSE ${pmConversations.userLow} END`,
    )
    .leftJoin(last, eq(last.id, pmConversations.lastMessageId))
    .where(
      or(
        eq(pmConversations.userLow, userId),
        eq(pmConversations.userHigh, userId),
      ),
    )
    .orderBy(desc(pmConversations.updatedAt))
  return rows
    .filter((row) => row.lastMessageId !== null)
    .map((row) => ({
      id: row.id,
      updatedAt: row.updatedAt,
      other: {
        username: row.otherUsername,
        displayName: row.otherName,
        status: row.otherStatus,
        avatarKey: row.otherAvatar,
      },
      lastBody: row.lastBody ?? "",
      lastFromMe: row.lastSenderId === userId,
      unread: isUnread(row, userId),
      unreadCount: isUnread(row, userId) ? row.unreadCount : 0,
      typing: isTyping(row.otherTypingUntil, now),
    }))
}

/** A thread with someone: the latest page of messages, oldest first. */
export async function thread(
  db: Db,
  input: { viewerId: number; otherId: number; before?: number },
) {
  const conversation = await conversationOf(db, input.viewerId, input.otherId)
  if (!conversation)
    return { conversation: null, messages: [], more: false, knuffs: [] }
  const rows = await db
    .select({
      id: pmMessages.id,
      senderId: pmMessages.senderId,
      body: pmMessages.body,
      createdAt: pmMessages.createdAt,
      reactionCounts: subjects.reactionCounts,
    })
    .from(pmMessages)
    .innerJoin(subjects, eq(subjects.id, pmMessages.id))
    .where(
      and(
        eq(pmMessages.conversationId, conversation.id),
        input.before ? lt(pmMessages.id, input.before) : undefined,
      ),
    )
    .orderBy(desc(pmMessages.id))
    .limit(THREAD_PAGE + 1)
  const messages = rows.slice(0, THREAD_PAGE).reverse()
  const more = rows.length > THREAD_PAGE
  // Knuffs between this page's oldest message and where it ends (ids sort
  // by time, so they slot in among the messages). Older ones come with
  // the older page.
  const knuffs = await db
    .select({
      id: pmKnuffs.id,
      senderId: pmKnuffs.senderId,
      createdAt: pmKnuffs.createdAt,
    })
    .from(pmKnuffs)
    .where(
      and(
        eq(pmKnuffs.conversationId, conversation.id),
        more && messages[0] ? gt(pmKnuffs.id, messages[0].id) : undefined,
        input.before ? lt(pmKnuffs.id, input.before) : undefined,
      ),
    )
    .orderBy(pmKnuffs.id)
  return { conversation, messages, more, knuffs }
}

/** Moves the viewer's read pointer up to `upTo` (never back). */
export async function markThreadRead(
  db: Db,
  viewerId: number,
  otherId: number,
  upTo: number,
) {
  const pair = friendPair(viewerId, otherId)
  const column =
    viewerId === pair.userLow ? "low_last_read_id" : "high_last_read_id"
  await db.run(
    sql`UPDATE pm_conversations SET ${sql.raw(column)} = MAX(${sql.raw(column)}, ${upTo})
        WHERE user_low = ${pair.userLow} AND user_high = ${pair.userHigh}
          AND ${upTo} <= COALESCE(last_message_id, 0)`,
  )
}

/**
 * Says the viewer is typing to someone until `until` (0: stopped). Only an
 * existing conversation: before the first message there's no one to tell.
 */
export async function setTyping(
  db: Db,
  viewerId: number,
  otherId: number,
  until: number,
) {
  const pair = friendPair(viewerId, otherId)
  const column =
    viewerId === pair.userLow ? "low_typing_until" : "high_typing_until"
  await db.run(
    sql`UPDATE pm_conversations SET ${sql.raw(column)} = ${until}
        WHERE user_low = ${pair.userLow} AND user_high = ${pair.userHigh}`,
  )
}

/**
 * Sends a Knuff to someone: only in an existing conversation (after a first
 * message), to an active member, and not again within the cooldown.
 */
export async function sendKnuff(
  db: Db,
  input: { viewer: Viewer; otherId: number; otherActive: boolean; now: number },
): Promise<"sent" | "too_soon" | "no_chat" | "not_allowed"> {
  const { viewer, otherId, now } = input
  if (!isActive(viewer) || !input.otherActive) return "not_allowed"
  const pair = friendPair(viewer.id, otherId)
  const column = viewer.id === pair.userLow ? "low_knuff_at" : "high_knuff_at"
  // The cooldown is checked in the same statement, so two quick taps send one.
  const sent = await db.all<{ id: number }>(
    sql`UPDATE pm_conversations SET ${sql.raw(column)} = ${now}
        WHERE user_low = ${pair.userLow} AND user_high = ${pair.userHigh}
          AND ${sql.raw(column)} <= ${now - KNUFF_COOLDOWN_MS}
        RETURNING id`,
  )
  if (sent.length) {
    // The line both sides see in the thread.
    await db.insert(pmKnuffs).values({
      id: newId(now),
      conversationId: sent[0].id,
      senderId: viewer.id,
      createdAt: now,
    })
    return "sent"
  }
  return (await conversationOf(db, viewer.id, otherId)) ? "too_soon" : "no_chat"
}

/** Unread conversations, for the badge (also part of the pulse statement). */
export async function unreadConversations(db: Db, userId: number) {
  const row = await db.get<{
    n: number
  }>(sql`SELECT count(*) AS n FROM pm_conversations
    WHERE (user_low = ${userId} AND last_sender_id <> ${userId} AND last_message_id > low_last_read_id)
       OR (user_high = ${userId} AND last_sender_id <> ${userId} AND last_message_id > high_last_read_id)`)
  return row?.n ?? 0
}

/** Senders delete their own messages (admins any). */
export async function deleteMessage(db: Db, viewer: Viewer, messageId: number) {
  const [message] = await db
    .select({
      senderId: pmMessages.senderId,
      conversationId: pmMessages.conversationId,
    })
    .from(pmMessages)
    .where(eq(pmMessages.id, messageId))
  if (!message) return "not_found" as const
  if (
    !isActive(viewer) ||
    (message.senderId !== viewer.id && viewer.role !== "admin")
  )
    return "not_allowed" as const
  await db.batch([
    db.delete(subjects).where(eq(subjects.id, messageId)),
    // The conversation's "last message" moves back, so no phantom unread.
    db
      .update(pmConversations)
      .set({
        lastMessageId: sql`(SELECT max(id) FROM pm_messages WHERE conversation_id = ${message.conversationId})`,
        lastSenderId: sql`(SELECT sender_id FROM pm_messages WHERE conversation_id = ${message.conversationId} ORDER BY id DESC LIMIT 1)`,
      })
      .where(eq(pmConversations.id, message.conversationId)),
  ])
  return "deleted" as const
}

/** Is this user one of the two in the message's conversation? */
export async function inConversationOf(
  db: Db,
  messageId: number,
  userId: number,
) {
  const row = await db.get<{ ok: number }>(sql`SELECT EXISTS (
      SELECT 1 FROM pm_messages m JOIN pm_conversations c ON c.id = m.conversation_id
      WHERE m.id = ${messageId} AND (c.user_low = ${userId} OR c.user_high = ${userId})
    ) AS ok`)
  return Boolean(row?.ok)
}

/**
 * Where a private message lives, for a link to it: the other person's
 * username in the viewer's conversation, or null if it isn't theirs.
 */
export async function messageThreadFor(
  db: Db,
  messageId: number,
  viewerId: number,
) {
  const row = await db.get<{ username: string | null }>(sql`SELECT
      (SELECT u.username FROM pm_messages m
         JOIN pm_conversations c ON c.id = m.conversation_id
         JOIN users u ON u.id = CASE WHEN c.user_low = ${viewerId} THEN c.user_high ELSE c.user_low END
        WHERE m.id = ${messageId} AND (c.user_low = ${viewerId} OR c.user_high = ${viewerId})) AS username`)
  return row?.username ?? null
}
