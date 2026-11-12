import { BIRTHDAY_SOON_DAYS, daysUntilBirthday } from "#lib/domain/birthdays.ts"
import { db } from "#lib/server/db/index.ts"
import { members } from "#lib/server/services/profiles.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async () => {
  const all = await members(db())
  const now = Date.now()
  // "Fyller år snart": the next two weeks' birthdays, soonest first.
  const birthdays = all
    .filter((member) => member.status === "active")
    .map((member) => ({
      username: member.username,
      displayName: member.displayName,
      avatarKey: member.avatarKey,
      days: daysUntilBirthday(
        { day: member.birthdayDay, month: member.birthdayMonth },
        now,
      ),
    }))
    .filter(
      (member): member is typeof member & { days: number } =>
        member.days !== null && member.days <= BIRTHDAY_SOON_DAYS,
    )
    .sort((a, b) => a.days - b.days)
  return { members: all, birthdays }
}
