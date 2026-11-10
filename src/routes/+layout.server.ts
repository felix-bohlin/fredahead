import { db } from "#lib/server/db/index.ts"
import { seedingProgress } from "#lib/server/services/birthday.ts"
import { pulse } from "#lib/server/services/notifications.ts"
import { announceLevelUps } from "#lib/server/services/points.ts"
import type { LayoutServerLoad } from "./$types"

export const load: LayoutServerLoad = async ({ locals }) => {
  const user = locals.user
  if (!user) return { user: null, seeding: null, pulse: null }
  const [seeding, pulseNow] = await Promise.all([
    seedingProgress(db()),
    // The badge is right on first paint; the client keeps it fresh.
    pulse(db(), user.id),
    // This runs on full page loads and after form posts (invalidateAll), so
    // a member who just passed a level hears about it right away; the
    // nightly cron catches the rest (points from other people's reactions).
    announceLevelUps(db(), Date.now(), { userId: user.id }),
  ])
  return {
    user: {
      id: user.id,
      displayName: user.displayName,
      username: user.username,
      role: user.role,
      avatarKey: user.avatarKey,
    },
    seeding,
    pulse: pulseNow,
  }
}
