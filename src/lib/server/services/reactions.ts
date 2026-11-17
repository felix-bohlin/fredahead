/**
 * Reactions on anything with a subject (posts, wall posts, photos, comments,
 * private and group messages). Counts live on subjects.reaction_counts (triggers);
 * the owner gets one notification per item that updates itself.
 */
import { and, eq, inArray, or, sql } from "drizzle-orm"
import { newId } from "#lib/domain/ids.ts"
import { isActive, type Viewer } from "#lib/domain/permissions.ts"
import { REACTIONS, type ReactionId } from "#lib/domain/reactions.ts"
import type { Db } from "../db/client.ts"
import {
  comments,
  notifications,
  reactions,
  subjects,
  users,
} from "../db/schema.ts"
import { inGroupOf } from "./groups.ts"
import { inConversationOf } from "./messages.ts"

export async function react(
  db: Db,
  input: {
    viewer: Viewer
    subjectId: number
    emoji: ReactionId
    on: boolean
    now: number
  },
): Promise<"done" | "not_found" | "not_allowed"> {
  const { viewer, subjectId, emoji, now } = input
  if (!isActive(viewer)) return "not_allowed"
  const [subject] = await db
    .select({
      kind: subjects.kind,
      ownerId: subjects.ownerId,
      ownerStatus: users.status,
    })
    .from(subjects)
    .leftJoin(users, eq(users.id, subjects.ownerId))
    .where(eq(subjects.id, subjectId))
  if (!subject) return "not_found"
  // Private messages: only the two people in the conversation; group
  // messages: only the group's members.
  if (
    (subject.kind === "message" &&
      !(await inConversationOf(db, subjectId, viewer.id))) ||
    (subject.kind === "group_message" &&
      (await inGroupOf(db, subjectId, viewer.id)) === null)
  )
    return "not_found"

  const key = and(
    eq(reactions.subjectId, subjectId),
    eq(reactions.userId, viewer.id),
    eq(reactions.emoji, emoji),
  )
  if (!input.on) {
    await db.delete(reactions).where(key)
    return "done"
  }
  // Adding twice is a no-op (and doesn't notify twice).
  const [existing] = await db
    .select({ emoji: reactions.emoji })
    .from(reactions)
    .where(key)
  if (existing) return "done"

  const insert = db
    .insert(reactions)
    .values({ subjectId, userId: viewer.id, emoji, createdAt: now })
    .onConflictDoNothing()
  const notify =
    subject.ownerId !== null &&
    subject.ownerId !== viewer.id &&
    subject.ownerStatus === "active"
  if (!notify) {
    await insert
    return "done"
  }
  await db.batch([
    insert,
    db
      .insert(notifications)
      .values({
        id: newId(now),
        recipientId: subject.ownerId!,
        kind: "reaction",
        groupKey: `reaction:${subjectId}`,
        actorId: viewer.id,
        subjectId,
        data: { emoji },
        count: 1,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [notifications.recipientId, notifications.groupKey],
        set: {
          actorId: viewer.id,
          data: { emoji },
          count: sql`${notifications.count} + 1`,
          readAt: null,
          updatedAt: now,
        },
      }),
  ])
  return "done"
}

/** The viewer's own reactions on a page of subjects. */
export async function myReactions(
  db: Db,
  viewerId: number,
  subjectIds: number[],
): Promise<Map<number, ReactionId[]>> {
  const mine = new Map<number, ReactionId[]>()
  if (!subjectIds.length) return mine
  const rows = await db
    .select({ subjectId: reactions.subjectId, emoji: reactions.emoji })
    .from(reactions)
    .where(
      and(
        eq(reactions.userId, viewerId),
        inArray(reactions.subjectId, subjectIds),
      ),
    )
  for (const row of rows) {
    const list = mine.get(row.subjectId) ?? []
    list.push(row.emoji as ReactionId)
    mine.set(row.subjectId, list)
  }
  return mine
}

/** The viewer's reactions on these subjects and on every comment under them. */
export async function myReactionsWithComments(
  db: Db,
  viewerId: number,
  parentIds: number[],
): Promise<Map<number, ReactionId[]>> {
  const mine = new Map<number, ReactionId[]>()
  if (!parentIds.length) return mine
  const rows = await db
    .select({ subjectId: reactions.subjectId, emoji: reactions.emoji })
    .from(reactions)
    .where(
      and(
        eq(reactions.userId, viewerId),
        or(
          inArray(reactions.subjectId, parentIds),
          inArray(
            reactions.subjectId,
            db
              .select({ id: comments.id })
              .from(comments)
              .where(inArray(comments.parentId, parentIds)),
          ),
        ),
      ),
    )
  for (const row of rows) {
    const list = mine.get(row.subjectId) ?? []
    list.push(row.emoji as ReactionId)
    mine.set(row.subjectId, list)
  }
  return mine
}

export type ReactorGroup = {
  id: ReactionId
  glyph: string
  people: {
    username: string
    displayName: string
    status: string
    avatarKey: string | null
  }[]
}

/** Who reacted with what, in catalog order, earliest first. */
export async function reactorsOf(
  db: Db,
  subjectId: number,
): Promise<ReactorGroup[]> {
  const rows = await db
    .select({
      emoji: reactions.emoji,
      username: users.username,
      displayName: users.displayName,
      status: users.status,
      avatarKey: users.avatarKey,
    })
    .from(reactions)
    .innerJoin(users, eq(users.id, reactions.userId))
    .where(eq(reactions.subjectId, subjectId))
    .orderBy(reactions.createdAt)
  return REACTIONS.map((r) => ({
    id: r.id,
    glyph: r.glyph,
    people: rows
      .filter((row) => row.emoji === r.id)
      .map(({ emoji: _emoji, ...person }) => person),
  })).filter((group) => group.people.length)
}

/**
 * Who reacted on a subject, for this viewer: null when there is no such
 * subject, or it's a private or group message in someone else's conversation. The
 * "who reacted" page and the drawer's endpoint both read it from here.
 */
export async function reactorsFor(
  db: Db,
  subjectId: number,
  viewerId: number,
): Promise<{ kind: string; groups: ReactorGroup[] } | null> {
  if (!Number.isSafeInteger(subjectId) || subjectId <= 0) return null
  const [subject] = await db
    .select({ kind: subjects.kind })
    .from(subjects)
    .where(eq(subjects.id, subjectId))
  if (!subject) return null
  // Reactions on messages are only for the people in the conversation.
  if (
    (subject.kind === "message" &&
      !(await inConversationOf(db, subjectId, viewerId))) ||
    (subject.kind === "group_message" &&
      (await inGroupOf(db, subjectId, viewerId)) === null)
  )
    return null
  return { kind: subject.kind, groups: await reactorsOf(db, subjectId) }
}
