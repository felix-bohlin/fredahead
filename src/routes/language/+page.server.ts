import { redirect, type Actions } from "@sveltejs/kit"
import { eq } from "drizzle-orm"
import { LOCALE_COOKIE, localeCookieOptions } from "#lib/domain/locale.ts"
import { safeBack } from "#lib/domain/redirects.ts"
import { isLocale } from "#lib/paraglide/runtime.js"
import { db } from "#lib/server/db/index.ts"
import { users } from "#lib/server/db/schema.ts"

export const load = () => redirect(303, "/")

export const actions: Actions = {
  default: async ({ request, cookies, locals }) => {
    const form = await request.formData()
    const locale = String(form.get("locale") ?? "")
    if (isLocale(locale)) {
      cookies.set(LOCALE_COOKIE, locale, localeCookieOptions)
      // Remembered on the account, so it follows you to other devices at login.
      if (locals.user)
        await db()
          .update(users)
          .set({ locale })
          .where(eq(users.id, locals.user.id))
    }
    redirect(303, safeBack(form.get("back")))
  },
}
