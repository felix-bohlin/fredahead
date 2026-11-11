/**
 * Friends and friend requests (rules in domain/friends.ts), and the status
 * line. Becoming friends writes a "friends" event to the feed; requests and
 * acceptances notify.
 */
import { and, desc, eq, or, sql } from "drizzle-orm"
import type { Mood } from "#lib/domain/moods.ts"
import {
  cleanStatus,
  type FriendAction,
  friendPair,
  friendTransition,
  type Relation,
  relationOf,
} from "#lib/domain/friends.ts"
import { newId } from "#lib/domain/ids.ts"
import { isActive, type Viewer } from "#lib/domain/permissions.ts"
import type { Db } from "../db/client.ts"
import { assertInBatch, isGuardFailure } from "../db/guard.ts"
import {
  activities,
  friendRequests,
  friendships,
  notifications,
  users,
} from "../db/schema.ts"
import { wantPush } from "../push/queue.ts"

/** Status events merge per person and hour, so tinkering doesn't flood the feed. */
const STATUS_COALESCE_MS = 60 * 60 * 1000

export async function relation(
  db: Db,
  viewerId: number,
  otherId: number,
): Promise<Relation> {
  if (viewerId === otherId) return "self"
  const pair = friendPair(viewerId, otherId)
  const [row] = await db
    .select({
      friends: sql<number>`EXISTS (SELECT 1 FROM friendships WHERE user_low = ${pair.userLow} AND user_high = ${pair.userHigh})`,
      sent: sql<number>`EXISTS (SELECT 1 FROM friend_requests WHERE from_id = ${viewerId} AND to_id = ${otherId})`,
      received: sql<number>`EXISTS (SELECT 1 FROM friend_requests WHERE from_id = ${otherId} AND to_id = ${viewerId})`,
    })
    .from(sql`(SELECT 1)`)
  return relationOf({
    viewerId,
    otherId,
    friends: Boolean(row?.friends),
    sent: Boolean(row?.sent),
    received: Boolean(row?.received),
  })
}

export async function friendAction(
  db: Db,
  input: { viewer: Viewer; otherId: number; action: FriendAction; now: number },
): Promise<"done" | "not_allowed" | "not_found" | "nothing"> {
  const { viewer, otherId, now } = input
  if (!isActive(viewer)) return "not_allowed"
  const [other] = await db
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, otherId))
  // Placeholders (the birthday person before the reveal) can't answer.
  if (!other || other.status !== "active") return "not_found"
  const step = friendTransition(
    await relation(db, viewer.id, otherId),
    input.action,
  )
  if (!step) return "nothing"

  const pair = friendPair(viewer.id, otherId)
  try {
    if (step === "create_request") {
      await db.batch([
        db
          .insert(friendRequests)
          .values({ fromId: viewer.id, toId: otherId, createdAt: now })
          .onConflictDoNothing(),
        db
          .insert(notifications)
          .values({
            id: newId(now),
            recipientId: otherId,
            kind: "friend_request",
            groupKey: `friend_request:${viewer.id}`,
            actorId: viewer.id,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [notifications.recipientId, notifications.groupKey],
            set: { readAt: null, updatedAt: now },
          }),
      ])
      wantPush([otherId])
    } else if (step === "befriend") {
      // The other person asked: accepting is mutual.
      await db.batch([
        assertInBatch(
          db,
          sql`EXISTS (SELECT 1 FROM friend_requests WHERE from_id = ${otherId} AND to_id = ${viewer.id})`,
        ),
        db
          .delete(friendRequests)
          .where(
            or(
              and(
                eq(friendRequests.fromId, otherId),
                eq(friendRequests.toId, viewer.id),
              ),
              and(
                eq(friendRequests.fromId, viewer.id),
                eq(friendRequests.toId, otherId),
              ),
            ),
          ),
        db
          .insert(friendships)
          .values({ ...pair, createdAt: now })
          .onConflictDoNothing(),
        // The request's notification has done its job.
        db
          .delete(notifications)
          .where(
            and(
              eq(notifications.recipientId, viewer.id),
              eq(notifications.groupKey, `friend_request:${otherId}`),
            ),
          ),
        db.insert(notifications).values({
          id: newId(now),
          recipientId: otherId,
          kind: "friend_accepted",
          groupKey: `friend_accepted:${viewer.id}:${now}`,
          actorId: viewer.id,
          createdAt: now,
          updatedAt: now,
        }),
        db.insert(activities).values({
          id: newId(now),
          kind: "friends",
          feedClass: "event",
          actorId: viewer.id,
          targetUserId: otherId,
          createdAt: now,
          updatedAt: now,
        }),
      ])
      wantPush([otherId])
    } else if (step === "delete_request") {
      const [from, to] =
        input.action === "cancel" ? [viewer.id, otherId] : [otherId, viewer.id]
      await db.batch([
        db
          .delete(friendRequests)
          .where(
            and(eq(friendRequests.fromId, from), eq(friendRequests.toId, to)),
          ),
        db
          .delete(notifications)
          .where(
            and(
              eq(notifications.recipientId, to),
              eq(notifications.groupKey, `friend_request:${from}`),
            ),
          ),
      ])
    } else {
      await db.batch([
        db
          .delete(friendships)
          .where(
            and(
              eq(friendships.userLow, pair.userLow),
              eq(friendships.userHigh, pair.userHigh),
            ),
          ),
        // Best friends must be friends: unfriending ends that too.
        db
          .update(users)
          .set({ bestFriendId: null, bestFriendSince: null })
          .where(
            or(
              and(eq(users.id, viewer.id), eq(users.bestFriendId, otherId)),
              and(eq(users.id, otherId), eq(users.bestFriendId, viewer.id)),
            ),
          ),
      ])
    }
  } catch (error) {
    if (isGuardFailure(error)) return "nothing"
    throw error
  }
  return "done"
}

const friendColumns = {
  id: users.id,
  username: users.username,
  displayName: users.displayName,
  status: users.status,
  avatarKey: users.avatarKey,
  isBirthdayPerson: users.isBirthdayPerson,
}

/** A member's friends, most recent first. */
export function friendsOf(db: Db, userId: number) {
  return db
    .select({ ...friendColumns, since: friendships.createdAt })
    .from(friendships)
    .innerJoin(
      users,
      sql`${users.id} = CASE WHEN ${friendships.userLow} = ${userId} THEN ${friendships.userHigh} ELSE ${friendships.userLow} END`,
    )
    .where(
      or(eq(friendships.userLow, userId), eq(friendships.userHigh, userId)),
    )
    .orderBy(desc(friendships.createdAt))
}

/** Requests waiting for this member's answer. */
export function incomingRequests(db: Db, userId: number) {
  return db
    .select({ ...friendColumns, at: friendRequests.createdAt })
    .from(friendRequests)
    .innerJoin(users, eq(users.id, friendRequests.fromId))
    .where(eq(friendRequests.toId, userId))
    .orderBy(desc(friendRequests.createdAt))
}

/**
 * Sets (or clears) the status line and its mood ("Mitt humör"); a set one
 * becomes a feed event. A mood on its own is a status too.
 */
export async function setStatus(
  db: Db,
  input: { viewer: Viewer; text: string; mood?: Mood | null; now: number },
): Promise<"saved" | "cleared" | "too_long" | "not_allowed"> {
  const { viewer, now } = input
  if (!isActive(viewer)) return "not_allowed"
  const text = cleanStatus(input.text)
  const mood = input.mood ?? null
  if (text === false) return "too_long"
  if (text === null && mood === null) {
    await db
      .update(users)
      .set({ statusText: null, statusMood: null, statusAt: null })
      .where(eq(users.id, viewer.id))
    return "cleared"
  }
  const data = { text: text ?? "", mood }
  const coalesceKey = `status:${viewer.id}:${Math.floor(now / STATUS_COALESCE_MS)}`
  await db.batch([
    db
      .update(users)
      .set({ statusText: text, statusMood: mood, statusAt: now })
      .where(eq(users.id, viewer.id)),
    db
      .insert(activities)
      .values({
        id: newId(now),
        kind: "status",
        feedClass: "event",
        actorId: viewer.id,
        data,
        coalesceKey,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: activities.coalesceKey,
        targetWhere: sql`coalesce_key IS NOT NULL`,
        set: { data, updatedAt: now },
      }),
  ])
  return "saved"
}
