/**
 * Saving your own profile (name, presentation, birthday) and removing your
 * profile picture, from the form on your profile page.
 */
import { env } from "cloudflare:workers"
import { parseDayMonth } from "#lib/domain/birthdays.ts"
import { cleanBody } from "#lib/domain/text.ts"
import { normalizeDisplayName } from "#lib/domain/usernames.ts"
import { db } from "#lib/server/db/index.ts"
import { forgetCachedUser } from "#lib/server/auth/session.ts"
import { drainTrash } from "#lib/server/media.ts"
import { forgetBirthdays } from "#lib/server/services/celebrations.ts"
import { setAvatar } from "#lib/server/services/photos.ts"
import {
  PRESENTATION_MAX,
  updateProfile,
} from "#lib/server/services/profiles.ts"

export type ProfileProblem = "name" | "presentation" | "birthday"

export async function saveProfile(
  userId: number,
  form: FormData,
): Promise<ProfileProblem | null> {
  const displayName = normalizeDisplayName(
    String(form.get("displayName") ?? ""),
  )
  if (!displayName) return "name"
  const rawPresentation = String(form.get("presentation") ?? "")
  const presentation = rawPresentation.trim()
    ? cleanBody(rawPresentation, PRESENTATION_MAX)
    : ""
  if (presentation === null) return "presentation"
  const birthday = parseDayMonth(
    String(form.get("birthdayDay") ?? ""),
    String(form.get("birthdayMonth") ?? ""),
  )
  if (!birthday) return "birthday"
  await updateProfile(db(), userId, { displayName, presentation, ...birthday })
  forgetCachedUser(userId)
  forgetBirthdays()
  return null
}

export async function removeAvatar(userId: number) {
  await setAvatar(db(), userId, null)
  forgetCachedUser(userId)
  await drainTrash(db(), env.MEDIA)
}
