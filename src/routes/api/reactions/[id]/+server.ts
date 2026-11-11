/** Who reacted on a subject (JSON), for the drawer a long press opens. */
import { json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { jsonError } from "#lib/server/http.ts"
import { reactorsFor } from "#lib/server/services/reactions.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) return jsonError(401, "login")
  const found = await reactorsFor(db(), Number(params.id), locals.user.id)
  if (!found) return jsonError(404, "not_found")
  return json(
    { groups: found.groups },
    { headers: { "cache-control": "no-store" } },
  )
}
