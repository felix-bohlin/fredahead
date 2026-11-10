/** The app's one polling endpoint: unread count and the feed's head (no writes). */
import { json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { pulse } from "#lib/server/services/notifications.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async ({ locals }) => {
  const result = await pulse(db(), locals.user!.id)
  return json(result, { headers: { "cache-control": "no-store" } })
}
