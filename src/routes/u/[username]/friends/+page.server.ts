import { error } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { friendsOf } from "#lib/server/services/friends.ts"
import { profileByUsername } from "#lib/server/services/profiles.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ params }) => {
  const profile = await profileByUsername(db(), params.username)
  if (!profile) error(404)
  const friends = await friendsOf(db(), profile.id)
  return {
    profile: { username: profile.username, displayName: profile.displayName },
    friends: friends.filter((friend) => friend.status !== "deleted"),
  }
}
