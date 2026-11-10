/**
 * The link on the birthday person's printed card. GET has no side effects
 * (chat apps fetch links for previews); the claim itself is the passkey
 * ceremony (/api/auth/passkey/options, purpose "claim").
 */
import { isWellFormedToken } from "#lib/domain/tokens.ts"
import { db } from "#lib/server/db/index.ts"
import { claimInfo } from "#lib/server/services/birthday.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ params, setHeaders }) => {
  setHeaders({ "referrer-policy": "no-referrer", "cache-control": "no-store" })
  const bp = isWellFormedToken(params.token)
    ? await claimInfo(db(), params.token)
    : null
  return { name: bp?.displayName ?? null }
}
