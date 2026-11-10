import { error, fail } from "@sveltejs/kit"
import { and, eq, isNotNull } from "drizzle-orm"
import { canAdminister } from "#lib/domain/permissions.ts"
import {
  normalizeDisplayName,
  normalizeUsername,
  usernameProblem,
} from "#lib/domain/usernames.ts"
import { db } from "#lib/server/db/index.ts"
import { users } from "#lib/server/db/schema.ts"
import {
  birthdayPerson,
  createClaimLink,
  saveBirthdayPerson,
} from "#lib/server/services/birthday.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async () => {
  const bp = await birthdayPerson(db())
  const [card] = bp
    ? await db()
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, bp.id), isNotNull(users.claimTokenHash)))
    : []
  return { bp, hasCard: Boolean(card) }
}

export const actions: Actions = {
  /** A new link for the printed card (the old card stops working). */
  claimLink: async ({ locals }) => {
    if (!canAdminister(locals.user)) error(404)
    const result = await createClaimLink(db())
    if (!result.ok) return fail(409, { problem: result.problem })
    return { claimToken: result.token }
  },
  save: async ({ locals, request }) => {
    if (!canAdminister(locals.user)) error(404)
    const form = await request.formData()
    const displayName = normalizeDisplayName(
      String(form.get("displayName") ?? ""),
    )
    const username = normalizeUsername(String(form.get("username") ?? ""))
    if (!displayName) return fail(400, { problem: "bad_name" as const })
    const problem = usernameProblem(username)
    if (problem)
      return fail(400, {
        problem:
          problem === "reserved"
            ? ("reserved_username" as const)
            : ("bad_username" as const),
      })
    const result = await saveBirthdayPerson(db(), {
      displayName,
      username,
      now: Date.now(),
    })
    if (result === "username_taken") return fail(409, { problem: result })
    return { result }
  },
}
