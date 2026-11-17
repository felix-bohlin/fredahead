/**
 * Flat comments on posts (timeline and wall) and photos. A comment is a
 * subject too, so it can get reactions.
 */
import { asc, eq, inArray, sql } from "drizzle-orm"
import { newId } from "#lib/domain/ids.ts"
import { can, isActive, type Viewer } from "#lib/domain/permissions.ts"
import type { ReactionId } from "#lib/domain/reactions.ts"
import { cleanBody } from "#lib/domain/text.ts"
import type { Db } from "../db/client.ts"
import { assertInBatch, isGuardFailure } from "../db/guard.ts"
import { comments, notifications, subjects, users } from "../db/schema.ts"
import { wantPush } from "../push/queue.ts"
import { mentionNotifications, mentionRecipients } from "./mentions.ts"
import { myReactionsWithComments } from "./reactions.ts"

export const COMMENT_MAX = 1000

export type CommentView = {
  id: number
  parentId: number
  body: string
  createdAt: number
  editedAt: number | null
  authorId: number
  author: {
    username: string
    displayName: string
    status: "placeholder" | "active" | "deleted"
    avatarKey: string | null
  }
  reactionCounts: Partial<Record<string, number>>
}

export async function addComment(
  db: Db,
  input: { author: Viewer; parentId: number; body: string; now: number },
): Promise<
  | { ok: true; id: number }
  | { ok: false; problem: "empty" | "too_long" | "not_found" | "not_allowed" }
> {
  const { author, parentId, now } = input
  if (!isActive(author)) return { ok: false, problem: "not_allowed" }
  const body = cleanBody(input.body, COMMENT_MAX)
  if (!body)
    return { ok: false, problem: input.body.trim() ? "too_long" : "empty" }

  const [parent] = await db
    .select({
      kind: subjects.kind,
      ownerId: subjects.ownerId,
      ownerStatus: users.status,
    })
    .from(subjects)
    .leftJoin(users, eq(users.id, subjects.ownerId))
    .where(eq(subjects.id, parentId))
  // Flat: posts and photos take comments, comments don't.
  if (!parent || (parent.kind !== "post" && parent.kind !== "photo"))
    return { ok: false, problem: "not_found" }
  // The parent's owner hears about it as a comment already.
  const mentioned = await mentionRecipients(db, body, author.id, [
    parent.ownerId,
  ])

  const id = newId(now)
  const statements = [
    assertInBatch(
      db,
      sql`EXISTS (SELECT 1 FROM subjects WHERE id = ${parentId})`,
    ),
    db
      .insert(subjects)
      .values({ id, kind: "comment", ownerId: author.id, createdAt: now }),
    db
      .insert(comments)
      .values({ id, parentId, authorId: author.id, body, createdAt: now }),
    ...mentionNotifications(db, mentioned, {
      actorId: author.id,
      subjectId: id,
      now,
    }),
  ] as const
  const notify =
    parent.ownerId !== null &&
    parent.ownerId !== author.id &&
    parent.ownerStatus === "active"
  try {
    if (notify) {
      await db.batch([
        ...statements,
        db
          .insert(notifications)
          .values({
            id: newId(now),
            recipientId: parent.ownerId!,
            kind: "comment",
            groupKey: `comment:${parentId}`,
            actorId: author.id,
            subjectId: parentId,
            count: 1,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [notifications.recipientId, notifications.groupKey],
            set: {
              actorId: author.id,
              count: sql`${notifications.count} + 1`,
              readAt: null,
              updatedAt: now,
            },
          }),
      ])
      wantPush([parent.ownerId!])
    } else {
      await db.batch([...statements])
    }
  } catch (error) {
    if (isGuardFailure(error)) return { ok: false, problem: "not_found" }
    throw error
  }
  return { ok: true, id }
}

const commentColumns = {
  id: comments.id,
  parentId: comments.parentId,
  body: comments.body,
  createdAt: comments.createdAt,
  editedAt: comments.editedAt,
  authorId: comments.authorId,
  username: users.username,
  displayName: users.displayName,
  status: users.status,
  avatarKey: users.avatarKey,
  reactionCounts: subjects.reactionCounts,
}

function toView(row: {
  id: number
  parentId: number
  body: string
  createdAt: number
  editedAt: number | null
  authorId: number
  username: string
  displayName: string
  status: "placeholder" | "active" | "deleted"
  avatarKey: string | null
  reactionCounts: Partial<Record<string, number>> | null
}): CommentView {
  return {
    id: row.id,
    parentId: row.parentId,
    body: row.body,
    createdAt: row.createdAt,
    editedAt: row.editedAt,
    authorId: row.authorId,
    author: {
      username: row.username,
      displayName: row.displayName,
      status: row.status,
      avatarKey: row.avatarKey,
    },
    reactionCounts: row.reactionCounts ?? {},
  }
}

/**
 * Comments of several parents, oldest first within each. With `latest`,
 * only that many of the newest per parent (the feed shows two).
 */
export async function commentsFor(
  db: Db,
  parentIds: number[],
  options: { latest?: number } = {},
): Promise<Map<number, CommentView[]>> {
  const byParent = new Map<number, CommentView[]>()
  if (!parentIds.length) return byParent
  // With `latest`, the newest few per parent come from a window function,
  // inside the same query (one round trip to D1).
  let latestIds
  if (options.latest) {
    const ranked = db
      .select({
        id: comments.id,
        rank: sql<number>`row_number() OVER (PARTITION BY ${comments.parentId} ORDER BY ${comments.id} DESC)`.as(
          "rank",
        ),
      })
      .from(comments)
      .where(inArray(comments.parentId, parentIds))
      .as("ranked")
    latestIds = db
      .select({ id: ranked.id })
      .from(ranked)
      .where(sql`${ranked.rank} <= ${options.latest}`)
  }
  const rows = await db
    .select(commentColumns)
    .from(comments)
    .innerJoin(subjects, eq(subjects.id, comments.id))
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(
      latestIds
        ? inArray(comments.id, latestIds)
        : inArray(comments.parentId, parentIds),
    )
    .orderBy(asc(comments.id))
  for (const row of rows) {
    const list = byParent.get(row.parentId) ?? []
    list.push(toView(row))
    byParent.set(row.parentId, list)
  }
  return byParent
}

export async function commentById(db: Db, id: number) {
  const [row] = await db
    .select({
      ...commentColumns,
      parentKind: sql<string>`(SELECT kind FROM subjects p WHERE p.id = ${comments.parentId})`,
    })
    .from(comments)
    .innerJoin(subjects, eq(subjects.id, comments.id))
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(eq(comments.id, id))
  return row ? { ...toView(row), parentKind: row.parentKind } : null
}

/** Authors, the owner of what was commented on, and admins may delete. */
export async function deleteComment(
  db: Db,
  viewer: Viewer,
  commentId: number,
): Promise<
  | { ok: true; parentId: number }
  | { ok: false; problem: "not_found" | "not_allowed" }
> {
  const [row] = await db
    .select({
      authorId: comments.authorId,
      parentId: comments.parentId,
      parentOwnerId: sql<
        number | null
      >`(SELECT owner_id FROM subjects p WHERE p.id = ${comments.parentId})`,
    })
    .from(comments)
    .where(eq(comments.id, commentId))
  if (!row) return { ok: false, problem: "not_found" }
  const allowed =
    can(viewer, "delete", { kind: "comment", authorId: row.authorId }) ||
    (isActive(viewer) && row.parentOwnerId === viewer.id)
  if (!allowed) return { ok: false, problem: "not_allowed" }
  await db.delete(subjects).where(eq(subjects.id, commentId))
  return { ok: true, parentId: row.parentId }
}

export type CommentItem = CommentView & {
  mine: ReactionId[]
  canDelete: boolean
}

/**
 * What a page of posts or photos needs for its comment and reaction bars:
 * the viewer's own reactions on each parent, and its comments (all, or the
 * latest few) with the viewer's reactions and delete rights.
 */
export async function interactionsFor(
  db: Db,
  viewer: Viewer,
  parents: { id: number; ownerId: number | null }[],
  options: { latest?: number } = {},
) {
  const parentIds = parents.map((parent) => parent.id)
  // Side by side: the viewer's reactions cover the parents and all their
  // comments, so they don't wait for the comments.
  const [byParent, mine] = await Promise.all([
    commentsFor(db, parentIds, options),
    myReactionsWithComments(db, viewer.id, parentIds),
  ])
  const ownerOf = new Map(parents.map((parent) => [parent.id, parent.ownerId]))
  const result = new Map<
    number,
    { mine: CommentItem["mine"]; comments: CommentItem[] }
  >()
  for (const id of parentIds) {
    result.set(id, {
      mine: mine.get(id) ?? [],
      comments: (byParent.get(id) ?? []).map((comment) => ({
        ...comment,
        mine: mine.get(comment.id) ?? [],
        canDelete:
          can(viewer, "delete", {
            kind: "comment",
            authorId: comment.authorId,
          }) ||
          (isActive(viewer) && ownerOf.get(id) === viewer.id),
      })),
    })
  }
  return result
}
