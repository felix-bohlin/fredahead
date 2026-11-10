import { isWellFormedToken } from "#lib/domain/tokens.ts"
import { db } from "#lib/server/db/index.ts"
import { inviteInfo } from "#lib/server/services/auth.ts"
import type { PageServerLoad } from "./$types"

// GET has no side effects: chat apps fetch links for previews.
export const load: PageServerLoad = async ({ params, setHeaders }) => {
  setHeaders({ "referrer-policy": "no-referrer", "cache-control": "no-store" })
  if (!isWellFormedToken(params.token))
    return { status: "unknown" as const, inviterName: null }
  return inviteInfo(db(), params.token, Date.now())
}
