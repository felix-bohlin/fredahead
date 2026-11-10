/** The birthday person's welcome splash, right after claiming the account. */
import { redirect } from "@sveltejs/kit"
import { isBirthday } from "#lib/domain/birthdays.ts"
import { requestNow } from "#lib/server/clock.ts"
import { db } from "#lib/server/db/index.ts"
import { birthdayPerson, revealStats } from "#lib/server/services/birthday.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals, cookies }) => {
  const bp = await birthdayPerson(db())
  // Only for them; everyone else has seen it all already.
  if (!bp || bp.id !== locals.user?.id) redirect(303, "/")
  return {
    bp: { username: bp.username, displayName: bp.displayName },
    // Launch day may not be their birthday: then it's a belated present.
    birthday: isBirthday(
      { day: bp.birthdayDay, month: bp.birthdayMonth },
      requestNow(cookies),
    ),
    stats: await revealStats(db(), bp.id),
  }
}
