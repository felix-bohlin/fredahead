import { error, fail } from "@sveltejs/kit"
import { canAdminister } from "#lib/domain/permissions.ts"
import { db } from "#lib/server/db/index.ts"
import {
  answerInviteRequest,
  inviteRequests,
} from "#lib/server/services/invites.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals }) => {
  if (!canAdminister(locals.user)) error(404)
  return { requests: await inviteRequests(db(), Date.now()) }
}

async function answer(locals: App.Locals, request: Request, approve: boolean) {
  if (!canAdminister(locals.user)) error(404)
  const userId = Number((await request.formData()).get("userId"))
  if (!Number.isSafeInteger(userId)) return fail(400)
  const result = await answerInviteRequest(db(), {
    userId,
    approve,
    now: Date.now(),
  })
  if (result === "not_found") return fail(404)
  return { answered: result }
}

export const actions: Actions = {
  approve: ({ locals, request }) => answer(locals, request, true),
  decline: ({ locals, request }) => answer(locals, request, false),
}
