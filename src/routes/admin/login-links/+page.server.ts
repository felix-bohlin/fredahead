import { error, fail } from "@sveltejs/kit"
import { canAdminister } from "#lib/domain/permissions.ts"
import { db } from "#lib/server/db/index.ts"
import { activeMembers, createAdminLink } from "#lib/server/services/auth.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals }) => {
  if (!canAdminister(locals.user)) error(404)
  return { members: await activeMembers(db()) }
}

export const actions: Actions = {
  default: async ({ locals, request, url }) => {
    if (!canAdminister(locals.user)) error(404)
    const userId = Number((await request.formData()).get("userId"))
    const member = (await activeMembers(db())).find((m) => m.id === userId)
    if (!member) return fail(400, { problem: "member" as const })
    const token = await createAdminLink(db(), {
      userId,
      createdBy: locals.user!.id,
      now: Date.now(),
    })
    return { link: `${url.origin}/l/${token}`, name: member.displayName }
  },
}
