/** The newest conversations, for the header's messages popover (no writes). */
import { json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { conversations } from "#lib/server/services/inbox.ts"
import type { RequestHandler } from "./$types"

/** As many as fit the popover; the rest are on /messages. */
const SHOWN = 8

export const GET: RequestHandler = async ({ locals }) => {
  const items = await conversations(db(), locals.user!.id)
  return json(
    {
      now: Date.now(),
      items: items.slice(0, SHOWN),
      more: items.length > SHOWN,
    },
    { headers: { "cache-control": "no-store" } },
  )
}
