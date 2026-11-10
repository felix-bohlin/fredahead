import { error, fail } from "@sveltejs/kit"
import { and, eq, isNotNull } from "drizzle-orm"
import {
  isPastDay,
  parseDayMonth,
  parseRevealDate,
} from "#lib/domain/birthdays.ts"
import { canAdminister } from "#lib/domain/permissions.ts"
import {
  normalizeDisplayName,
  normalizeUsername,
  usernameProblem,
} from "#lib/domain/usernames.ts"
import { requestNow } from "#lib/server/clock.ts"
import { db } from "#lib/server/db/index.ts"
import { users } from "#lib/server/db/schema.ts"
import {
  birthdayPerson,
  createClaimLink,
  revealDate,
  saveBirthdayPerson,
  saveRevealDate,
} from "#lib/server/services/birthday.ts"
import { forgetBirthdays } from "#lib/server/services/celebrations.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async () => {
  const [bp, date] = await Promise.all([
    birthdayPerson(db()),
    revealDate(db(), Date.now(), 0),
  ])
  const [card] = bp
    ? await db()
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, bp.id), isNotNull(users.claimTokenHash)))
    : []
  return { bp, hasCard: Boolean(card), revealDate: date }
}

export const actions: Actions = {
  /** Launch day, and the birthday person's own birthday. */
  reveal: async ({ locals, request, cookies }) => {
    if (!canAdminister(locals.user)) error(404)
    const bp = await birthdayPerson(db())
    if (!bp || bp.status !== "placeholder")
      return fail(409, { problem: "claimed" as const })
    const form = await request.formData()
    const raw = String(form.get("revealDate") ?? "").trim()
    const date = raw ? parseRevealDate(raw) : null
    if (raw && (!date || isPastDay(date, requestNow(cookies))))
      return fail(400, { problem: "bad_date" as const })
    const birthday = parseDayMonth(
      String(form.get("birthdayDay") ?? ""),
      String(form.get("birthdayMonth") ?? ""),
    )
    if (!birthday) return fail(400, { problem: "birthday" as const })
    await saveRevealDate(db(), date)
    await db().update(users).set(birthday).where(eq(users.id, bp.id))
    forgetBirthdays()
    return { revealSaved: true }
  },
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
