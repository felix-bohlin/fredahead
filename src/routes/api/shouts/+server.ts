/** The shoutbox's poll: shouts after the last id the client has (JSON). */
import { json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { latestShouts } from "#lib/server/services/shouts.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async ({ url }) => {
  const after = Number(url.searchParams.get("after"))
  const result = await latestShouts(
    db(),
    Number.isSafeInteger(after) && after > 0 ? after : undefined,
  )
  return json(result, { headers: { "cache-control": "no-store" } })
}
