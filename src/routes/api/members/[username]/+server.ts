/** A member's hover card: the little profile that pops up over a name or avatar. */
import { error, json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { profileCard } from "#lib/server/services/profiles.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async ({ params, locals }) => {
  const card = await profileCard(db(), locals.user!.id, params.username)
  if (!card) error(404)
  // Status and points move slowly; a hover a minute later is fresh enough.
  return json(card, { headers: { "cache-control": "private, max-age=60" } })
}
