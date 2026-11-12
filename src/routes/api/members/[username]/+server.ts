/** A member's hover card: the little profile that pops up over a name or avatar. */
import { error, json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { profileCard } from "#lib/server/services/profiles.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async ({ params, locals }) => {
  const card = await profileCard(db(), locals.user!.id, params.username)
  if (!card) error(404)
  // Not cached by the browser: the card's friend buttons follow where you
  // stand, and a stale one offers "Adda som vän" right after you asked. The
  // card keeps its own copy while you stay on a page.
  return json(card, { headers: { "cache-control": "no-store" } })
}
