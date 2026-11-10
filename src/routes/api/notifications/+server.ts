/** The newest notifications, for the bell's popover (no writes). */
import { json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { listNotifications } from "#lib/server/services/notifications.ts"
import type { RequestHandler } from "./$types"

/** As many as fit the popover; the rest are a click away on /notifications. */
const SHOWN = 8

export const GET: RequestHandler = async ({ locals }) => {
  const { items } = await listNotifications(db(), locals.user!.id)
  return json(
    {
      now: Date.now(),
      items: items.slice(0, SHOWN),
      more: items.length > SHOWN,
    },
    { headers: { "cache-control": "no-store" } },
  )
}
