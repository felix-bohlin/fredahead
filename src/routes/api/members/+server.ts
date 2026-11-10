/** Who can be @mentioned: everyone who isn't deleted (about 50 people, so all at once). */
import { json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { members } from "#lib/server/services/profiles.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async () => {
  const rows = await members(db())
  return json(
    rows.map(({ username, displayName, avatarKey }) => ({
      username,
      displayName,
      avatarKey,
    })),
    // New members are rare; a page load a minute later is fresh enough.
    { headers: { "cache-control": "private, max-age=60" } },
  )
}
