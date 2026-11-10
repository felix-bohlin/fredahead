import { fail, redirect } from "@sveltejs/kit"
import { env } from "cloudflare:workers"
import { endSession, forgetCachedUser } from "#lib/server/auth/session.ts"
import { db } from "#lib/server/db/index.ts"
import { clearSessionCookie } from "#lib/server/http.ts"
import { drainTrash } from "#lib/server/media.ts"
import { deleteAccount } from "#lib/server/services/account.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = ({ locals }) => ({
  username: locals.user!.username,
})

export const actions: Actions = {
  delete: async ({ locals, request, cookies, url }) => {
    const me = locals.user!
    const form = await request.formData()
    // Typing your username is the confirmation (works without JavaScript).
    if (
      String(form.get("confirm") ?? "")
        .trim()
        .toLowerCase() !== me.username
    )
      return fail(400, { problem: "confirm" as const })
    const result = await deleteAccount(db(), me, {
      eraseContent: form.get("erase") === "on",
    })
    if (!result.ok) return fail(409, { problem: result.problem })
    forgetCachedUser(me.id)
    if (locals.sessionId) await endSession(db(), locals.sessionId)
    clearSessionCookie(cookies, url)
    // Pictures go now rather than at night (the cron catches the rest).
    await drainTrash(db(), env.MEDIA)
    redirect(303, "/login?bye=1")
  },
}
