import { db } from "#lib/server/db/index.ts"
import { leaderboard } from "#lib/server/services/points.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async () => ({
  rows: await leaderboard(db()),
})
