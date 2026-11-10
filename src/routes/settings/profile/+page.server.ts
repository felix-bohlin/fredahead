import { fail } from "@sveltejs/kit"
import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { cleanBody } from "#lib/domain/text.ts"
import { normalizeDisplayName } from "#lib/domain/usernames.ts"
import { db } from "#lib/server/db/index.ts"
import { users } from "#lib/server/db/schema.ts"
import { forgetCachedUser } from "#lib/server/auth/session.ts"
import { drainTrash } from "#lib/server/media.ts"
import { forgetBirthdays } from "#lib/server/services/celebrations.ts"
import { setAvatar } from "#lib/server/services/photos.ts"
import {
  PRESENTATION_MAX,
  updateProfile,
} from "#lib/server/services/profiles.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals }) => {
  const [me] = await db()
    .select({
      displayName: users.displayName,
      username: users.username,
      presentation: users.presentation,
      birthdayDay: users.birthdayDay,
      birthdayMonth: users.birthdayMonth,
      avatarKey: users.avatarKey,
    })
    .from(users)
    .where(eq(users.id, locals.user!.id))
  return { me }
}

function dayMonth(day: string, month: string) {
  const d = Number(day)
  const m = Number(month)
  if (!d || !m) return { birthdayDay: null, birthdayMonth: null }
  const valid =
    m >= 1 &&
    m <= 12 &&
    d >= 1 &&
    d <= new Date(Date.UTC(2000, m, 0)).getUTCDate()
  return valid ? { birthdayDay: d, birthdayMonth: m } : null
}

export const actions: Actions = {
  removeAvatar: async ({ locals }) => {
    await setAvatar(db(), locals.user!.id, null)
    forgetCachedUser(locals.user!.id)
    await drainTrash(db(), env.MEDIA)
    return { avatarRemoved: true }
  },
  save: async ({ locals, request }) => {
    const form = await request.formData()
    const displayName = normalizeDisplayName(
      String(form.get("displayName") ?? ""),
    )
    if (!displayName) return fail(400, { problem: "name" as const })
    const rawPresentation = String(form.get("presentation") ?? "")
    const presentation = rawPresentation.trim()
      ? cleanBody(rawPresentation, PRESENTATION_MAX)
      : ""
    if (presentation === null)
      return fail(400, { problem: "presentation" as const })
    const birthday = dayMonth(
      String(form.get("birthdayDay") ?? ""),
      String(form.get("birthdayMonth") ?? ""),
    )
    if (!birthday) return fail(400, { problem: "birthday" as const })
    await updateProfile(db(), locals.user!.id, {
      displayName,
      presentation,
      ...birthday,
    })
    forgetBirthdays()
    return { saved: true }
  },
}
