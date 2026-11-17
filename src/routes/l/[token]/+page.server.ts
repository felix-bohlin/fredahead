import { fail, redirect } from "@sveltejs/kit"
import { isWellFormedToken } from "#lib/domain/tokens.ts"
import { deviceLabel } from "#lib/domain/ua.ts"
import { db } from "#lib/server/db/index.ts"
import { setLocaleCookie, setSessionCookie } from "#lib/server/http.ts"
import { adminLinkInfo, consumeAdminLink } from "#lib/server/services/auth.ts"
import type { Actions, PageServerLoad } from "./$types"

// GET only describes the link; the POST below uses it (link previews are harmless).
export const load: PageServerLoad = async ({ params, setHeaders }) => {
  setHeaders({ "referrer-policy": "no-referrer", "cache-control": "no-store" })
  if (!isWellFormedToken(params.token))
    return {
      status: "unknown" as const,
      displayName: null,
      needsPassphrase: false,
    }
  return adminLinkInfo(db(), params.token, Date.now())
}

export const actions: Actions = {
  default: async ({ params, request, cookies, url }) => {
    if (!isWellFormedToken(params.token))
      return fail(400, { problem: "unknown" as const })
    const form = await request.formData()
    const passphrase = form.get("passphrase")
    const result = await consumeAdminLink(db(), {
      token: params.token,
      passphrase: typeof passphrase === "string" ? passphrase : null,
      uaLabel: deviceLabel(request.headers.get("user-agent")),
      now: Date.now(),
    })
    if (!result.ok)
      return fail(400, {
        problem: result.problem,
        triesLeft: "triesLeft" in result ? result.triesLeft : null,
      })
    setSessionCookie(cookies, url, result.token)
    setLocaleCookie(cookies, result.locale)
    // Straight to "save a passkey on this device".
    redirect(303, "/settings/security?new=1")
  },
}
