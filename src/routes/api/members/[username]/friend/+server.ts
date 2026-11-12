/**
 * The hover card's friend buttons (JSON): ask, say yes, or take an ask back.
 * Saying no and unfriending stay on the profile. Answers with the fresh card,
 * so the card shows where the two of you stand now; `done` is false when
 * nothing happened (the card was out of date), and then there's no toast.
 */
import { json } from "@sveltejs/kit"
import type { FriendAction } from "#lib/domain/friends.ts"
import { isSameOriginRequest } from "#lib/domain/origins.ts"
import { db } from "#lib/server/db/index.ts"
import { jsonError } from "#lib/server/http.ts"
import { friendAction } from "#lib/server/services/friends.ts"
import {
  profileByUsername,
  profileCard,
} from "#lib/server/services/profiles.ts"
import type { RequestHandler } from "./$types"

const CARD_ACTIONS = new Set<FriendAction>(["request", "accept", "cancel"])

export const POST: RequestHandler = async ({
  params,
  locals,
  request,
  url,
}) => {
  if (!isSameOriginRequest(request, url)) return jsonError(403, "origin")
  const body = (await request.json().catch(() => null)) as {
    do?: unknown
  } | null
  const action = body?.do as FriendAction
  if (!CARD_ACTIONS.has(action)) return jsonError(400, "action")
  const viewer = locals.user!
  const other = await profileByUsername(db(), params.username)
  if (!other) return jsonError(404, "not_found")
  const result = await friendAction(db(), {
    viewer,
    otherId: other.id,
    action,
    now: Date.now(),
  })
  if (result === "not_found") return jsonError(404, "not_found")
  if (result === "not_allowed") return jsonError(403, "not_allowed")
  const card = await profileCard(db(), viewer.id, params.username)
  if (!card) return jsonError(404, "not_found")
  return json(
    { done: result === "done", card },
    { headers: { "cache-control": "no-store" } },
  )
}
