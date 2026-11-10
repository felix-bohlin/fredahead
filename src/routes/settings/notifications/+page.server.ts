import { db } from "#lib/server/db/index.ts"
import { deviceCount } from "#lib/server/services/push.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals }) => ({
  devices: await deviceCount(db(), locals.user!.id),
})
