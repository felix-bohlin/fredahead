import { error } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { bookAlbum, bookAlbums, wallBook } from "#lib/server/services/book.ts"
import { profileByUsername } from "#lib/server/services/profiles.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ params, locals, url }) => {
  const profile = await profileByUsername(db(), params.username)
  if (!profile) error(404)
  const me = locals.user!
  // Your own wall's book, or anyone's for an admin (the birthday person's,
  // made before the big day).
  if (profile.id !== me.id && me.role !== "admin") error(404)
  const albumId = Number(url.searchParams.get("album")) || null
  const [posts, albums, album] = await Promise.all([
    wallBook(db(), profile.id),
    bookAlbums(db(), profile.id),
    albumId ? bookAlbum(db(), profile.id, albumId) : null,
  ])
  return {
    owner: {
      username: profile.username,
      displayName: profile.displayName,
      avatarKey: profile.avatarKey,
    },
    posts,
    albums,
    album,
  }
}
