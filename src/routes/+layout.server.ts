import { parseScheme, SCHEME_COOKIE } from "#lib/domain/scheme.ts"
import { db } from "#lib/server/db/index.ts"
import { requestNow } from "#lib/server/clock.ts"
import { seedingProgress } from "#lib/server/services/birthday.ts"
import { celebrations } from "#lib/server/services/celebrations.ts"
import { pulse } from "#lib/server/services/notifications.ts"
import { announceLevelUps } from "#lib/server/services/points.ts"
import { memberCount } from "#lib/server/services/ticker.ts"
import type { LayoutServerLoad } from "./$types"

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
  const user = locals.user
  // The header toggle's choice (null follows the device).
  const scheme = parseScheme(cookies.get(SCHEME_COOKIE))
  if (!user)
    return {
      user: null,
      members: 0,
      seeding: null,
      pulse: null,
      celebrations: null,
      scheme,
    }
  const now = requestNow(cookies)
  const [seeding, pulseNow, party, , members] = await Promise.all([
    // The 🤫 banner, until the birthday person claims their account.
    seedingProgress(db()),
    // The badge is right on first paint; the client keeps it fresh.
    pulse(db(), user.id),
    // This runs on full page loads and after form posts (invalidateAll), so
    // a member who just passed a level hears about it right away; the
    // nightly cron catches the rest (points from other people's reactions).
    // Birthdays today, and on 3 Dec the birthday person's banner.
    celebrations(db(), now),
    announceLevelUps(db(), Date.now(), { userId: user.id }),
    // The header's member counter ("Fredaheadare").
    memberCount(db()),
  ])
  return {
    user: {
      id: user.id,
      displayName: user.displayName,
      username: user.username,
      role: user.role,
      avatarKey: user.avatarKey,
      siteStyle: user.siteStyle,
    },
    members,
    seeding,
    pulse: pulseNow,
    celebrations: party,
    scheme,
  }
}
