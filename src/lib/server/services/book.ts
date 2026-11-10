/**
 * The keepsake book: a member's whole wall, oldest first, with photos and
 * comments, plus one album if they pick it. A printable page (the browser
 * makes the PDF), so it costs the server one page load.
 */
import { and, asc, eq, isNull, or } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import type { Db } from "../db/client.ts"
import { albums, photos, posts, subjects, users } from "../db/schema.ts"
import { commentsFor } from "./comments.ts"
import { photosOfPosts } from "./posts.ts"

/** More than any wall here will hold; a book has to end somewhere. */
export const BOOK_MAX_POSTS = 1000
export const BOOK_MAX_PHOTOS = 300

export async function wallBook(db: Db, ownerId: number) {
  const author = alias(users, "author")
  const rows = await db
    .select({
      id: posts.id,
      body: posts.body,
      createdAt: posts.createdAt,
      authorName: author.displayName,
      authorStatus: author.status,
      authorAvatar: author.avatarKey,
      reactionCounts: subjects.reactionCounts,
    })
    .from(posts)
    .innerJoin(subjects, eq(subjects.id, posts.id))
    .innerJoin(author, eq(author.id, posts.authorId))
    .where(eq(posts.wallOwnerId, ownerId))
    .orderBy(asc(posts.id))
    .limit(BOOK_MAX_POSTS)
  const ids = rows.map((row) => row.id)
  const [pictures, comments] = await Promise.all([
    photosOfPosts(db, ids),
    commentsFor(db, ids),
  ])
  return rows.map((row) => ({
    ...row,
    photos: pictures.get(row.id) ?? [],
    comments: (comments.get(row.id) ?? []).map((comment) => ({
      id: comment.id,
      body: comment.body,
      createdAt: comment.createdAt,
      authorName:
        comment.author.status === "deleted" ? null : comment.author.displayName,
    })),
  }))
}

/** Albums that could end the book: their own, and the shared ones. */
export function bookAlbums(db: Db, ownerId: number) {
  return db
    .select({ id: albums.id, title: albums.title })
    .from(albums)
    .where(or(eq(albums.ownerId, ownerId), isNull(albums.ownerId)))
    .orderBy(asc(albums.createdAt))
}

export async function bookAlbum(db: Db, ownerId: number, albumId: number) {
  const [album] = await db
    .select({ id: albums.id, title: albums.title })
    .from(albums)
    .where(
      and(
        eq(albums.id, albumId),
        or(eq(albums.ownerId, ownerId), isNull(albums.ownerId)),
      ),
    )
  if (!album) return null
  const pictures = await db
    .select({
      id: photos.id,
      key: photos.key,
      width: photos.width,
      height: photos.height,
      caption: photos.caption,
    })
    .from(photos)
    .where(and(eq(photos.albumId, album.id), eq(photos.state, "ready")))
    .orderBy(asc(photos.id))
    .limit(BOOK_MAX_PHOTOS)
  return { ...album, photos: pictures }
}
