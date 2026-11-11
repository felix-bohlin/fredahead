/**
 * One conversation's latest messages, for reading it inside the header's
 * popover: ?with=<username> or ?group=<id>. Reading and replying go through
 * the thread pages' own actions.
 */
import { error, json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { peek } from "#lib/server/services/inbox.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async ({ locals, url }) => {
  const username = url.searchParams.get("with")
  const group = Number(url.searchParams.get("group"))
  const target =
    username && /^[a-z][a-z0-9_]{2,19}$/.test(username)
      ? { with: username }
      : Number.isSafeInteger(group) && group > 0
        ? { group }
        : null
  if (!target) error(400)
  const result = await peek(db(), locals.user!.id, target)
  if (!result) error(404)
  return json(
    { now: Date.now(), ...result },
    { headers: { "cache-control": "no-store" } },
  )
}
