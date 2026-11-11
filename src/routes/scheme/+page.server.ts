import { redirect, type Actions } from "@sveltejs/kit"
import { safeBack } from "#lib/domain/redirects.ts"
import {
  parseScheme,
  SCHEME_COOKIE,
  schemeCookieOptions,
} from "#lib/domain/scheme.ts"

export const load = () => redirect(303, "/")

/** The header toggle without JavaScript (with it, the browser sets the cookie). */
export const actions: Actions = {
  default: async ({ request, cookies }) => {
    const form = await request.formData()
    const scheme = parseScheme(form.get("scheme"))
    if (scheme) cookies.set(SCHEME_COOKIE, scheme, schemeCookieOptions)
    redirect(303, safeBack(form.get("back")))
  },
}
