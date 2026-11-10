import { redirect, type Actions } from "@sveltejs/kit"
import { isLocale } from "#lib/paraglide/runtime.js"
import { safeBack } from "#lib/domain/redirects.ts"
import { LOCALE_COOKIE, localeCookieOptions } from "#lib/domain/locale.ts"

export const load = () => redirect(303, "/")

export const actions: Actions = {
  default: async ({ request, cookies }) => {
    const form = await request.formData()
    const locale = String(form.get("locale") ?? "")
    if (isLocale(locale)) {
      cookies.set(LOCALE_COOKIE, locale, localeCookieOptions)
    }
    redirect(303, safeBack(form.get("back")))
  },
}
