import { db } from "#lib/server/db/index.ts"
import { seedingProgress } from "#lib/server/services/birthday.ts"
import type { LayoutServerLoad } from "./$types"

export const load: LayoutServerLoad = async ({ locals }) => ({
  user: locals.user
    ? {
        id: locals.user.id,
        displayName: locals.user.displayName,
        username: locals.user.username,
        role: locals.user.role,
        avatarKey: locals.user.avatarKey,
      }
    : null,
  seeding: locals.user ? await seedingProgress(db()) : null,
})
