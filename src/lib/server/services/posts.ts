/**
 * Timeline posts: your own words (and up to six photos) on the shared feed.
 * Wall posts live in profiles.ts.
 */
import { and, asc, eq, inArray, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import { checkPost, POST_MAX, type PostProblem } from "#lib/domain/feed.ts"
import { newId } from "#lib/domain/ids.ts"
import { can, isActive, type Viewer } from "#lib/domain/permissions.ts"
import { cleanBody } from "#lib/domain/text.ts"
import type { Db } from "../db/client.ts"
import { assertInBatch, isGuardFailure } from "../db/guard.ts"
import { mentionNotifications, mentionRecipients } from "./mentions.ts"
import {
  activities,
  photos,
  postPhotos,
  posts,
  subjects,
  users,
} from "../db/schema.ts"

export async function createPost(
  db: Db,
  input: { author: Viewer; body: string; photoIds: number[]; now: number },
): Promise<
  | { ok: true; postId: number }
  | { ok: false; problem: PostProblem | "not_allowed" | "photos" }
> {
  const { author, now } = input
  if (!isActive(author)) return { ok: false, problem: "not_allowed" }
  const checked = checkPost(input)
  if (!checked.ok) return checked
  const { body, photoIds } = checked
  const mentioned = await mentionRecipients(db, body, author.id)

  const postId = newId(now)
  const statements = [
    db
      .insert(subjects)
      .values({ id: postId, kind: "post", ownerId: author.id, createdAt: now }),
    db
      .insert(posts)
      .values({ id: postId, authorId: author.id, body, createdAt: now }),
    db.insert(activities).values({
      id: newId(now),
      kind: "post",
      feedClass: "post",
      actorId: author.id,
      subjectId: postId,
      createdAt: now,
      updatedAt: now,
    }),
    ...mentionNotifications(db, mentioned, {
      actorId: author.id,
      subjectId: postId,
      now,
    }),
  ] as const
  try {
    if (photoIds.length) {
      const ids = sql.join(
        photoIds.map((id) => sql`${id}`),
        sql`, `,
      )
      await db.batch([
        // Every photo must be yours and not used yet.
        assertInBatch(
          db,
          sql`(SELECT count(*) FROM photos WHERE id IN (${ids}) AND uploader_id = ${author.id} AND state = 'unattached') = ${photoIds.length}`,
        ),
        ...statements,
        db.insert(postPhotos).values(
          photoIds.map((photoId, position) => ({
            postId,
            photoId,
            position,
          })),
        ),
        db
          .update(photos)
          .set({ state: "ready" })
          .where(inArray(photos.id, photoIds)),
      ])
    } else {
      await db.batch([...statements])
    }
  } catch (error) {
    if (isGuardFailure(error)) return { ok: false, problem: "photos" }
    throw error
  }
  return { ok: true, postId }
}

export type PostPhoto = {
  id: number
  key: string
  width: number
  height: number
}

/** Photos of the given posts, in their order, grouped by post id. */
export async function photosOfPosts(db: Db, postIds: number[]) {
  const byPost = new Map<number, PostPhoto[]>()
  if (!postIds.length) return byPost
  const rows = await db
    .select({
      postId: postPhotos.postId,
      id: photos.id,
      key: photos.key,
      width: photos.width,
      height: photos.height,
    })
    .from(postPhotos)
    .innerJoin(photos, eq(photos.id, postPhotos.photoId))
    .where(inArray(postPhotos.postId, postIds))
    .orderBy(asc(postPhotos.position))
  for (const { postId, ...photo } of rows) {
    const list = byPost.get(postId) ?? []
    list.push(photo)
    byPost.set(postId, list)
  }
  return byPost
}

/** One post (timeline or wall) with its author, wall owner and photos. */
export async function postById(db: Db, id: number) {
  const author = alias(users, "author")
  const wallOwner = alias(users, "wall_owner")
  const [row] = await db
    .select({
      id: posts.id,
      kind: posts.kind,
      pollEndsAt: posts.pollEndsAt,
      body: posts.body,
      createdAt: posts.createdAt,
      editedAt: posts.editedAt,
      authorId: posts.authorId,
      authorUsername: author.username,
      authorName: author.displayName,
      authorStatus: author.status,
      authorAvatar: author.avatarKey,
      wallOwnerId: posts.wallOwnerId,
      wallOwnerUsername: wallOwner.username,
      wallOwnerName: wallOwner.displayName,
      reactionCounts: subjects.reactionCounts,
      commentCount: subjects.commentCount,
    })
    .from(posts)
    .innerJoin(subjects, eq(subjects.id, posts.id))
    .innerJoin(author, eq(author.id, posts.authorId))
    .leftJoin(wallOwner, eq(wallOwner.id, posts.wallOwnerId))
    .where(eq(posts.id, id))
  if (!row) return null
  const photosByPost = await photosOfPosts(db, [id])
  return { ...row, photos: photosByPost.get(id) ?? [] }
}

export async function editPost(
  db: Db,
  input: { viewer: Viewer; postId: number; body: string; now: number },
): Promise<"saved" | "empty" | "too_long" | "not_allowed" | "not_found"> {
  const [post] = await db
    .select({ authorId: posts.authorId, wallOwnerId: posts.wallOwnerId })
    .from(posts)
    .where(eq(posts.id, input.postId))
  if (!post) return "not_found"
  if (!can(input.viewer, "edit", { kind: "post", ...post }))
    return "not_allowed"
  const [{ photoCount }] = await db
    .select({ photoCount: sql<number>`count(*)` })
    .from(postPhotos)
    .where(eq(postPhotos.postId, input.postId))
  let body: string
  if (!input.body.trim()) {
    // Words are optional only when the post has photos.
    if (!photoCount) return "empty"
    body = ""
  } else {
    const cleaned = cleanBody(input.body, POST_MAX)
    if (cleaned === null) return "too_long"
    body = cleaned
  }
  // Newly mentioned people hear about it (the others were told already).
  const mentioned = await mentionRecipients(db, body, input.viewer.id, [
    post.wallOwnerId,
  ])
  await db.batch([
    db
      .update(posts)
      .set({ body, editedAt: input.now })
      .where(
        and(eq(posts.id, input.postId), eq(posts.authorId, input.viewer.id)),
      ),
    ...mentionNotifications(db, mentioned, {
      actorId: input.viewer.id,
      subjectId: input.postId,
      now: input.now,
    }),
  ])
  return "saved"
}
