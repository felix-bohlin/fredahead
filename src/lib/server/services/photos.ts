/**
 * Albums and photos. Personal albums belong to one member; shared albums
 * ("Födelsedag 2026") have no owner and anyone can add to them. The browser
 * resizes images before upload; this module only stores what /api/media
 * accepted.
 */
import { and, desc, eq, gt, lt, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import { newId } from "#lib/domain/ids.ts"
import {
  can,
  canAddToAlbum,
  canCreateSharedAlbum,
  type Viewer,
} from "#lib/domain/permissions.ts"
import { cleanBody } from "#lib/domain/text.ts"
import type { Db } from "../db/client.ts"
import { assertInBatch, isGuardFailure } from "../db/guard.ts"
import { activities, albums, photos, subjects, users } from "../db/schema.ts"

export const ALBUM_TITLE_MAX = 60
export const CAPTION_MAX = 500
const ALBUM_PAGE = 60
/** "Anna added 5 photos to X" events merge per member, album and hour. */
const COALESCE_MS = 60 * 60 * 1000

export function cleanTitle(raw: string): string | null {
  const title = raw.replace(/\s+/g, " ").trim()
  if (!title || [...title].length > ALBUM_TITLE_MAX) return null
  return title
}

export function cleanCaption(raw: string): string | null | false {
  if (!raw.trim()) return null
  return cleanBody(raw, CAPTION_MAX) ?? false
}

const owner = alias(users, "owner")

const albumCard = {
  id: albums.id,
  title: albums.title,
  kind: albums.kind,
  ownerId: albums.ownerId,
  ownerUsername: owner.username,
  ownerName: owner.displayName,
  photoCount: sql<number>`(SELECT count(*) FROM photos p WHERE p.album_id = ${albums.id} AND p.state = 'ready')`,
  coverKey: sql<
    string | null
  >`(SELECT p.key FROM photos p WHERE p.album_id = ${albums.id} AND p.state = 'ready' ORDER BY p.id DESC LIMIT 1)`,
  createdAt: albums.createdAt,
}

export type AlbumCard = Awaited<ReturnType<typeof userAlbums>>[number]

/** Shared albums first, then everyone's personal albums, newest first. */
export function allAlbums(db: Db) {
  return db
    .select(albumCard)
    .from(albums)
    .leftJoin(owner, eq(owner.id, albums.ownerId))
    .orderBy(desc(sql`${albums.kind} = 'shared'`), desc(albums.id))
}

export function userAlbums(db: Db, userId: number) {
  return db
    .select(albumCard)
    .from(albums)
    .leftJoin(owner, eq(owner.id, albums.ownerId))
    .where(eq(albums.ownerId, userId))
    .orderBy(desc(albums.id))
}

export async function albumById(db: Db, id: number) {
  const [row] = await db
    .select(albumCard)
    .from(albums)
    .leftJoin(owner, eq(owner.id, albums.ownerId))
    .where(eq(albums.id, id))
  return row ?? null
}

export async function createAlbum(
  db: Db,
  input: { viewer: Viewer; title: string; shared: boolean; now: number },
): Promise<
  { ok: true; id: number } | { ok: false; problem: "title" | "not_allowed" }
> {
  const title = cleanTitle(input.title)
  if (!title) return { ok: false, problem: "title" }
  if (input.shared && !canCreateSharedAlbum(input.viewer))
    return { ok: false, problem: "not_allowed" }
  if (!canAddToAlbum(input.viewer, { ownerId: input.viewer.id }))
    return { ok: false, problem: "not_allowed" }
  const id = newId(input.now)
  await db.insert(albums).values({
    id,
    kind: input.shared ? "shared" : "personal",
    ownerId: input.shared ? null : input.viewer.id,
    title,
    createdAt: input.now,
  })
  return { ok: true, id }
}

export async function renameAlbum(
  db: Db,
  viewer: Viewer,
  albumId: number,
  rawTitle: string,
): Promise<"renamed" | "title" | "not_allowed" | "not_found"> {
  const album = await albumById(db, albumId)
  if (!album) return "not_found"
  if (!can(viewer, "edit", { kind: "album", ownerId: album.ownerId }))
    return "not_allowed"
  const title = cleanTitle(rawTitle)
  if (!title) return "title"
  await db.update(albums).set({ title }).where(eq(albums.id, albumId))
  return "renamed"
}

/** Deletes an album and its photos (triggers queue the R2 objects). */
export async function deleteAlbum(
  db: Db,
  viewer: Viewer,
  albumId: number,
): Promise<"deleted" | "not_allowed" | "not_found"> {
  const album = await albumById(db, albumId)
  if (!album) return "not_found"
  if (!can(viewer, "delete", { kind: "album", ownerId: album.ownerId }))
    return "not_allowed"
  // Shared albums: only admins (owner null never matches a member).
  await db.delete(albums).where(eq(albums.id, albumId))
  return "deleted"
}

export async function albumPhotos(db: Db, albumId: number, before?: number) {
  const rows = await db
    .select({
      id: photos.id,
      key: photos.key,
      width: photos.width,
      height: photos.height,
      caption: photos.caption,
    })
    .from(photos)
    .where(
      and(
        eq(photos.albumId, albumId),
        eq(photos.state, "ready"),
        before ? lt(photos.id, before) : undefined,
      ),
    )
    .orderBy(desc(photos.id))
    .limit(ALBUM_PAGE + 1)
  return { photos: rows.slice(0, ALBUM_PAGE), more: rows.length > ALBUM_PAGE }
}

export type AddPhotoProblem = "not_allowed" | "gone"

/**
 * Stores an uploaded photo in an album: the photo and its subject, plus a
 * "photos" event that merges with the uploader's other photos in the same
 * album within the hour.
 */
export async function addPhoto(
  db: Db,
  input: {
    uploader: Viewer
    albumId: number
    key: string
    width: number
    height: number
    bytes: number
    caption: string | null
    now: number
  },
): Promise<{ ok: true; id: number } | { ok: false; problem: AddPhotoProblem }> {
  const { uploader, now } = input
  const [album] = await db
    .select({ ownerId: albums.ownerId })
    .from(albums)
    .where(eq(albums.id, input.albumId))
  if (!album) return { ok: false, problem: "gone" }
  if (!canAddToAlbum(uploader, album))
    return { ok: false, problem: "not_allowed" }

  const id = newId(now)
  const coalesceKey = `photos:${uploader.id}:${input.albumId}:${Math.floor(now / COALESCE_MS)}`
  try {
    await db.batch([
      assertInBatch(
        db,
        sql`EXISTS (SELECT 1 FROM albums WHERE id = ${input.albumId} AND (owner_id IS NULL OR owner_id = ${uploader.id}))`,
      ),
      db
        .insert(subjects)
        .values({ id, kind: "photo", ownerId: uploader.id, createdAt: now }),
      db.insert(photos).values({
        id,
        uploaderId: uploader.id,
        albumId: input.albumId,
        key: input.key,
        width: input.width,
        height: input.height,
        bytes: input.bytes,
        caption: input.caption,
        state: "ready",
        createdAt: now,
      }),
      db
        .insert(activities)
        .values({
          id: newId(now),
          kind: "photos",
          feedClass: "event",
          actorId: uploader.id,
          data: { albumId: input.albumId, count: 1, photoIds: [id] },
          coalesceKey,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: activities.coalesceKey,
          targetWhere: sql`coalesce_key IS NOT NULL`,
          set: {
            data: sql`json_set(${activities.data}, '$.count', json_extract(${activities.data}, '$.count') + 1, '$.photoIds[#]', ${id})`,
            updatedAt: now,
          },
        }),
    ])
  } catch (error) {
    if (isGuardFailure(error)) return { ok: false, problem: "gone" }
    throw error
  }
  return { ok: true, id }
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
      albumId: albums.id,
      albumTitle: albums.title,
      albumOwnerId: albums.ownerId,
      reactionCounts: subjects.reactionCounts,
      commentCount: subjects.commentCount,
    })
    .from(photos)
    .innerJoin(subjects, eq(subjects.id, photos.id))
    .innerJoin(uploader, eq(uploader.id, photos.uploaderId))
    .leftJoin(albums, eq(albums.id, photos.albumId))
    .where(and(eq(photos.id, id), eq(photos.state, "ready")))
  if (!row) return null
  if (row.albumId === null) return { ...row, newer: null, older: null }
  // Albums list newest first, so "next" is the older photo.
  const [[newer], [older]] = await Promise.all([
    db
      .select({ id: photos.id })
      .from(photos)
      .where(
        and(
          eq(photos.albumId, row.albumId),
          eq(photos.state, "ready"),
          gt(photos.id, id),
        ),
      )
      .orderBy(photos.id)
      .limit(1),
    db
      .select({ id: photos.id })
      .from(photos)
      .where(
        and(
          eq(photos.albumId, row.albumId),
          eq(photos.state, "ready"),
          lt(photos.id, id),
        ),
      )
      .orderBy(desc(photos.id))
      .limit(1),
  ])
  return { ...row, newer: newer?.id ?? null, older: older?.id ?? null }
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
  | { ok: true; albumId: number | null }
  | { ok: false; problem: "not_allowed" | "not_found" }
> {
  const [photo] = await db
    .select({
      uploaderId: photos.uploaderId,
      albumId: photos.albumId,
      albumOwnerId: albums.ownerId,
    })
    .from(photos)
    .leftJoin(albums, eq(albums.id, photos.albumId))
    .where(eq(photos.id, photoId))
  if (!photo) return { ok: false, problem: "not_found" }
  if (
    !can(viewer, "delete", {
      kind: "photo",
      uploaderId: photo.uploaderId,
      albumOwnerId: photo.albumOwnerId,
    })
  )
    return { ok: false, problem: "not_allowed" }
  await db.delete(subjects).where(eq(subjects.id, photoId))
  return { ok: true, albumId: photo.albumId }
}

/** Sets (or with null, removes) a member's avatar; the old one goes to the R2 trash. */
export async function setAvatar(db: Db, userId: number, key: string | null) {
  await db.update(users).set({ avatarKey: key }).where(eq(users.id, userId))
}

/**
 * A photo uploaded in the post composer: not in an album, and "unattached"
 * until the post is saved (the cron sweep deletes ones that never are).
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
  if (!canAddToAlbum(input.uploader, { ownerId: input.uploader.id }))
    return { ok: false, problem: "not_allowed" }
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
      albumId: null,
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
