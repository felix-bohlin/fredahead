/**
 * What a push says. Pushes carry no payload, so on each one the service
 * worker asks here. It says only how much is new, never what: a lock screen
 * is a public place (and the birthday person's phone is one too).
 */
import { json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { pulse } from "#lib/server/services/notifications.ts"
import { m } from "#lib/paraglide/messages.js"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async ({ locals }) => {
  const now = await pulse(db(), locals.user!.id)
  const parts = [
    now.unread ? m.push_notifications({ count: now.unread }) : null,
    now.pmUnread ? m.push_messages({ count: now.pmUnread }) : null,
  ].filter(Boolean)
  return json(
    {
      title: m.site_name(),
      body: parts.length ? parts.join(" · ") : m.push_nothing(),
      // Messages first: they're what people answer.
      url: now.pmUnread ? "/messages" : "/notifications",
      // One notification on the device, replaced by the next push.
      tag: "fredahead",
      // For the installed app's icon badge.
      count: now.unread + now.pmUnread,
    },
    { headers: { "cache-control": "no-store" } },
  )
}
