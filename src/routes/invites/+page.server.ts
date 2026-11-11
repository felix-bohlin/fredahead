import { fail } from "@sveltejs/kit"
import { canAdminister, canInvite } from "#lib/domain/permissions.ts"
import { db } from "#lib/server/db/index.ts"
import { birthdayPerson } from "#lib/server/services/birthday.ts"
import {
  createInvite,
  inviteAllowance,
  myInvites,
  requestMoreInvites,
  revokeInvite,
} from "#lib/server/services/invites.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals }) => {
  const now = Date.now()
  const user = locals.user!
  const [invites, bp, allowance] = await Promise.all([
    myInvites(db(), user.id, now),
    birthdayPerson(db()),
    inviteAllowance(db(), {
      userId: user.id,
      isAdmin: canAdminister(user),
      now,
    }),
  ])
  return {
    // null: unlimited (admins). Infinity doesn't survive serialization.
    invitesLeft: Number.isFinite(allowance.left) ? allowance.left : null,
    requested: allowance.requested,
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
    const created = await createInvite(db(), {
      inviterId: locals.user!.id,
      note,
      now: Date.now(),
    })
    if (!created.ok) return fail(429, { limit: true })
    return { link: `${url.origin}/invite/${created.token}` }
  },
  requestMore: async ({ locals }) => {
    if (!canInvite(locals.user)) return fail(403)
    await requestMoreInvites(db(), { userId: locals.user!.id, now: Date.now() })
    return { requested: true }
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
