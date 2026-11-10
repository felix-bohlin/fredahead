import { db } from "#lib/server/db/index.ts"
import { seedingProgress } from "#lib/server/services/birthday.ts"
import { pulse } from "#lib/server/services/notifications.ts"
import type { LayoutServerLoad } from "./$types"

export const load: LayoutServerLoad = async ({ locals }) => {
  const user = locals.user
  if (!user) return { user: null, seeding: null, pulse: null }
  const [seeding, pulseNow] = await Promise.all([
    seedingProgress(db()),
    // The badge is right on first paint; the client keeps it fresh.
    pulse(db(), user.id),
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
