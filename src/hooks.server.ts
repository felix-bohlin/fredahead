import type { Handle } from "@sveltejs/kit/hooks"
import { sequence } from "@sveltejs/kit/hooks"
import { paraglideMiddleware } from "#lib/paraglide/server.js"
import { LOCALE_COOKIE, localeCookieOptions } from "#lib/domain/locale.ts"

/**
 * Resolves the locale (cookie → browser language → Swedish) for this request
 * and writes it into <html lang>. We don't use URL-based locales, so the
 * request itself is never rewritten.
 *
 * On a first visit the resolved locale is saved in the cookie, so the browser's
 * Paraglide runtime reads the same value on hydration instead of re-deriving it
 * from navigator.languages (which can disagree with Accept-Language).
 */
const i18n: Handle = ({ event, resolve }) =>
  paraglideMiddleware(event.request, ({ locale }) => {
    if (!event.cookies.get(LOCALE_COOKIE)) {
      event.cookies.set(LOCALE_COOKIE, locale, localeCookieOptions)
    }
    return resolve(event, {
      transformPageChunk: ({ html }) =>
        html.replace("%paraglide.lang%", locale),
    })
  })

const securityHeaders: Handle = async ({ event, resolve }) => {
  const response = await resolve(event)
  // Members-only site: never indexed, never framed, minimal referrers.
  response.headers.set("X-Robots-Tag", "noindex, nofollow")
  response.headers.set("Referrer-Policy", "same-origin")
  response.headers.set("X-Content-Type-Options", "nosniff")
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  )
  return response
}

export const handle = sequence(i18n, securityHeaders)
