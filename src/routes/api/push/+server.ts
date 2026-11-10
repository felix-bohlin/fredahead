/**
 * Web Push subscriptions for the logged-in member: GET the server's public
 * key, POST a subscription (from PushManager.subscribe), DELETE to stop.
 */
import { error, json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { vapid } from "#lib/server/push/vapid.ts"
import {
  removeSubscription,
  saveSubscription,
} from "#lib/server/services/push.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async () => {
  const key = await vapid(db())
  return json(
    { publicKey: key.publicKey },
    { headers: { "cache-control": "private, max-age=3600" } },
  )
}

export const POST: RequestHandler = async ({ locals, request }) => {
  const body = (await request.json().catch(() => null)) as {
    endpoint?: unknown
    keys?: { p256dh?: unknown; auth?: unknown }
  } | null
  const saved = await saveSubscription(
    db(),
    locals.user!.id,
    {
      endpoint: body?.endpoint as string,
      p256dh: body?.keys?.p256dh as string | undefined,
      auth: body?.keys?.auth as string | undefined,
    },
    Date.now(),
  )
  if (!saved) error(400, "Not a push subscription")
  return json({ ok: true })
}

export const DELETE: RequestHandler = async ({ locals, request }) => {
  const body = (await request.json().catch(() => null)) as {
    endpoint?: unknown
  } | null
  if (typeof body?.endpoint === "string")
    await removeSubscription(db(), locals.user!.id, body.endpoint)
  return json({ ok: true })
}
