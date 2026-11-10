import { db } from "#lib/server/db/index.ts"
import { members } from "#lib/server/services/profiles.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async () => ({
  members: await members(db()),
})
