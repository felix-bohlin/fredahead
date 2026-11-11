/**
 * The site style (Klistermärke or Portalen, domain/site-style.ts) and the
 * member's profile theme: color, light/dark, heading font and vibe
 * (domain/profile-theme.ts). Plain forms; the page previews live with
 * JavaScript.
 */
import { fail } from "@sveltejs/kit"
import { eq } from "drizzle-orm"
import {
  DEFAULT_THEME,
  parseTheme,
  storedTheme,
} from "#lib/domain/profile-theme.ts"
import { db } from "#lib/server/db/index.ts"
import { users } from "#lib/server/db/schema.ts"
import { parseSiteStyle } from "#lib/domain/site-style.ts"
import { setProfileTheme, setSiteStyle } from "#lib/server/services/profiles.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals }) => {
  const [me] = await db()
    .select({ username: users.username, profileTheme: users.profileTheme })
    .from(users)
    .where(eq(users.id, locals.user!.id))
  const saved = storedTheme(me?.profileTheme)
  return {
    username: me?.username ?? "",
    theme: saved ?? DEFAULT_THEME,
    customized: saved !== null,
    siteStyle: locals.user!.siteStyle,
  }
}

export const actions: Actions = {
  /** The whole site's look for this member (Klistermärke or Portalen). */
  style: async ({ locals, request }) => {
    const style = parseSiteStyle((await request.formData()).get("style"))
    if (!style) return fail(400, { problem: "style" as const })
    await setSiteStyle(db(), locals.user!.id, style)
    return { styleSaved: style }
  },
  save: async ({ locals, request }) => {
    const form = await request.formData()
    const swatch = String(form.get("swatch") ?? "")
    const theme = parseTheme({
      source: swatch === "custom" ? form.get("custom") : swatch,
      scheme: form.get("scheme"),
      font: form.get("font"),
      vibe: form.get("vibe"),
    })
    if (!theme) return fail(400, { problem: "theme" as const })
    await setProfileTheme(db(), locals.user!.id, theme)
    return { saved: true }
  },
  reset: async ({ locals }) => {
    await setProfileTheme(db(), locals.user!.id, null)
    return { reset: true }
  },
}
