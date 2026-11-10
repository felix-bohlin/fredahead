import { redirect } from "@sveltejs/kit"
import { endSession } from "#lib/server/auth/session.ts"
import { db } from "#lib/server/db/index.ts"
import { clearSessionCookie } from "#lib/server/http.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = () => redirect(303, "/")

export const actions: Actions = {
  default: async ({ locals, cookies, url }) => {
    if (locals.sessionId) await endSession(db(), locals.sessionId)
    clearSessionCookie(cookies, url)
    redirect(303, "/login")
  },
}
