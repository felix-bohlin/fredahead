import { error } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { wallBook } from "#lib/server/services/book.ts"
import { profileByUsername } from "#lib/server/services/profiles.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ params, locals }) => {
  const profile = await profileByUsername(db(), params.username)
  if (!profile) error(404)
  const me = locals.user!
  // Your own wall's book, or anyone's for an admin (the birthday person's,
  // made before the big day).
  if (profile.id !== me.id && me.role !== "admin") error(404)
  const posts = await wallBook(db(), profile.id)
  return {
    owner: {
      username: profile.username,
      displayName: profile.displayName,
      avatarKey: profile.avatarKey,
    },
    posts,
  }
}
