/**
 * The shoutbox as a page: what the floating button links to without
 * JavaScript, and where the shout and delete forms post (with or without it).
 */
import { error, fail } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import {
  deleteShout,
  latestShouts,
  postShout,
} from "#lib/server/services/shouts.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async () => {
  const { shouts } = await latestShouts(db())
  return { now: Date.now(), shouts }
}

export const actions: Actions = {
  shout: async ({ locals, request }) => {
    const body = String((await request.formData()).get("body") ?? "")
    const result = await postShout(db(), {
      author: locals.user!,
      body,
      now: Date.now(),
    })
    if (!result.ok) return fail(400, { problem: result.problem, body })
    return { shouted: result.id }
  },
  delete: async ({ locals, request }) => {
    const id = Number((await request.formData()).get("id"))
    const result = await deleteShout(db(), locals.user!, id)
    if (result === "not_found") error(404)
    if (result === "not_allowed") error(403)
    return { deleted: true }
  },
}
