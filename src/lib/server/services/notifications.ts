/**
 * In-app notifications (no push, no email) and the pulse the app polls for
 * the unread badge and "new in the feed". Notifications are written by the
 * features themselves (wall posts, reactions, comments, invites, logins),
 * one row per group that counts up and turns unread again.
 */
import { and, desc, eq, isNull, lt, lte, sql } from "drizzle-orm"
import type { Db } from "../db/client.ts"
import { notifications, posts, subjects, users } from "../db/schema.ts"

const PAGE = 30

/** One statement, no writes: what the pulse needs. */
export async function pulse(db: Db, userId: number) {
  const row = await db.get<{
    unread: number
    pm: number
    head: number | null
    shout: number | null
    min: string | null
  }>(sql`SELECT
      (SELECT count(*) FROM notifications WHERE recipient_id = ${userId} AND read_at IS NULL) AS unread,
      (SELECT count(*) FROM pm_conversations
        WHERE (user_low = ${userId} AND last_sender_id <> ${userId} AND last_message_id > low_last_read_id)
           OR (user_high = ${userId} AND last_sender_id <> ${userId} AND last_message_id > high_last_read_id))
      + (SELECT count(*) FROM group_members gm JOIN group_chats g ON g.id = gm.group_id
        WHERE gm.user_id = ${userId} AND g.last_sender_id <> ${userId} AND g.last_message_id > gm.last_read_id) AS pm,
      (SELECT max(id) FROM activities) AS head,
      (SELECT max(id) FROM shouts) AS shout,
      (SELECT value FROM app_settings WHERE key = 'pulse_min_ms') AS min`)
  const min = Number(row?.min ? JSON.parse(row.min) : 0)
  return {
    unread: row?.unread ?? 0,
    /** Conversations and group chats with unread messages. */
    pmUnread: row?.pm ?? 0,
    head: row?.head ?? null,
    /** The newest shout, for the shoutbox button's "something new" dot. */
    shoutHead: row?.shout ?? null,
    minMs: Number.isFinite(min) ? min : 0,
  }
}

export async function listNotifications(
  db: Db,
  userId: number,
  before?: number,
) {
  const rows = await db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      count: notifications.count,
      data: notifications.data,
      readAt: notifications.readAt,
      updatedAt: notifications.updatedAt,
      subjectId: notifications.subjectId,
      subjectKind: subjects.kind,
      onWall: sql<boolean>`${posts.wallOwnerId} IS NOT NULL`,
      actorUsername: users.username,
      actorName: users.displayName,
      actorStatus: users.status,
      actorAvatar: users.avatarKey,
    })
    .from(notifications)
    .leftJoin(users, eq(users.id, notifications.actorId))
    .leftJoin(subjects, eq(subjects.id, notifications.subjectId))
    .leftJoin(posts, eq(posts.id, notifications.subjectId))
    .where(
      and(
        eq(notifications.recipientId, userId),
        before ? lt(notifications.updatedAt, before) : undefined,
      ),
    )
    .orderBy(desc(notifications.updatedAt), desc(notifications.id))
    .limit(PAGE + 1)
  return {
    items: rows
      .slice(0, PAGE)
      .map((row) => ({ ...row, onWall: Boolean(row.onWall) })),
    next: rows.length > PAGE ? rows[PAGE - 1].updatedAt : null,
  }
}

/** Marks everything up to what the viewer has seen as read. */
export async function markRead(
  db: Db,
  userId: number,
  upTo: number,
  now: number,
) {
  await db
    .update(notifications)
    .set({ readAt: now })
    .where(
      and(
        eq(notifications.recipientId, userId),
        isNull(notifications.readAt),
        lte(notifications.updatedAt, upTo),
      ),
    )
}
