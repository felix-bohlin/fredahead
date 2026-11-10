import { fail } from "@sveltejs/kit"
import { canInvite } from "#lib/domain/permissions.ts"
import { db } from "#lib/server/db/index.ts"
import { birthdayPerson } from "#lib/server/services/birthday.ts"
import {
  createInvite,
  myInvites,
  revokeInvite,
} from "#lib/server/services/invites.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals }) => {
  const now = Date.now()
  const [invites, bp] = await Promise.all([
    myInvites(db(), locals.user!.id, now),
    birthdayPerson(db()),
  ])
  return {
    invites: invites.map(({ tokenHash, ...rest }) => ({
      ...rest,
      id: tokenHash,
    })),
    // Warn while the birthday person hasn't claimed their account.
    secretFor: bp?.status === "placeholder" ? bp.displayName : null,
  }
}

export const actions: Actions = {
  create: async ({ locals, request, url }) => {
    if (!canInvite(locals.user)) return fail(403)
    const note =
      String((await request.formData()).get("note") ?? "")
        .trim()
        .slice(0, 60) || null
    const token = await createInvite(db(), {
      inviterId: locals.user!.id,
      note,
      now: Date.now(),
    })
    return { link: `${url.origin}/invite/${token}` }
  },
  revoke: async ({ locals, request }) => {
    const id = String((await request.formData()).get("id") ?? "")
    await revokeInvite(db(), {
      inviterId: locals.user!.id,
      tokenHash: id,
      now: Date.now(),
    })
    return { revoked: true }
  },
}
