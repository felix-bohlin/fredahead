/**
 * Photos. They only arrive with posts: the composer uploads them
 * "unattached" and the post's batch attaches them. The browser resizes images
 * before upload; this module only stores what /api/media accepted.
 */
import { and, eq } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import { newId } from "#lib/domain/ids.ts"
import { can, isActive, type Viewer } from "#lib/domain/permissions.ts"
import { cleanBody } from "#lib/domain/text.ts"
import type { Db } from "../db/client.ts"
import { photos, postPhotos, subjects, users } from "../db/schema.ts"

export const CAPTION_MAX = 500

export function cleanCaption(raw: string): string | null | false {
  if (!raw.trim()) return null
  return cleanBody(raw, CAPTION_MAX) ?? false
}

export async function photoById(db: Db, id: number) {
  const uploader = alias(users, "uploader")
  const [row] = await db
    .select({
      id: photos.id,
      key: photos.key,
      width: photos.width,
      height: photos.height,
      caption: photos.caption,
      createdAt: photos.createdAt,
      uploaderId: photos.uploaderId,
      uploaderUsername: uploader.username,
      uploaderName: uploader.displayName,
      uploaderAvatar: uploader.avatarKey,
      postId: postPhotos.postId,
      reactionCounts: subjects.reactionCounts,
      commentCount: subjects.commentCount,
    })
    .from(photos)
    .innerJoin(subjects, eq(subjects.id, photos.id))
    .innerJoin(uploader, eq(uploader.id, photos.uploaderId))
    .leftJoin(postPhotos, eq(postPhotos.photoId, photos.id))
    .where(and(eq(photos.id, id), eq(photos.state, "ready")))
  return row ?? null
}

export async function setCaption(
  db: Db,
  viewer: Viewer,
  photoId: number,
  rawCaption: string,
): Promise<"saved" | "too_long" | "not_allowed" | "not_found"> {
  const [photo] = await db
    .select({ uploaderId: photos.uploaderId })
    .from(photos)
    .where(eq(photos.id, photoId))
  if (!photo) return "not_found"
  if (!can(viewer, "edit", { kind: "photo", uploaderId: photo.uploaderId }))
    return "not_allowed"
  const caption = cleanCaption(rawCaption)
  if (caption === false) return "too_long"
  await db.update(photos).set({ caption }).where(eq(photos.id, photoId))
  return "saved"
}

/** Deletes a photo; its comments, reactions and R2 objects follow (triggers). */
export async function deletePhoto(
  db: Db,
  viewer: Viewer,
  photoId: number,
): Promise<
  | { ok: true; postId: number | null }
  | { ok: false; problem: "not_allowed" | "not_found" }
> {
  const [photo] = await db
    .select({ uploaderId: photos.uploaderId, postId: postPhotos.postId })
    .from(photos)
    .leftJoin(postPhotos, eq(postPhotos.photoId, photos.id))
    .where(eq(photos.id, photoId))
  if (!photo) return { ok: false, problem: "not_found" }
  if (!can(viewer, "delete", { kind: "photo", uploaderId: photo.uploaderId }))
    return { ok: false, problem: "not_allowed" }
  await db.delete(subjects).where(eq(subjects.id, photoId))
  return { ok: true, postId: photo.postId }
}

/** Sets (or with null, removes) a member's avatar; the old one goes to the R2 trash. */
export async function setAvatar(db: Db, userId: number, key: string | null) {
  await db.update(users).set({ avatarKey: key }).where(eq(users.id, userId))
}

/**
 * A photo uploaded in the post composer: "unattached" until the post is saved (the cron sweep deletes ones that never are).
 */
export async function addComposerPhoto(
  db: Db,
  input: {
    uploader: Viewer
    key: string
    width: number
    height: number
    bytes: number
    now: number
  },
): Promise<{ ok: true; id: number } | { ok: false; problem: "not_allowed" }> {
  if (!isActive(input.uploader)) return { ok: false, problem: "not_allowed" }
  const id = newId(input.now)
  await db.batch([
    db.insert(subjects).values({
      id,
      kind: "photo",
      ownerId: input.uploader.id,
      createdAt: input.now,
    }),
    db.insert(photos).values({
      id,
      uploaderId: input.uploader.id,
      key: input.key,
      width: input.width,
      height: input.height,
      bytes: input.bytes,
      state: "unattached",
      createdAt: input.now,
    }),
  ])
  return { ok: true, id }
}
