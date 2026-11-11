import type { Handle } from "@sveltejs/kit/hooks"
import { sequence } from "@sveltejs/kit/hooks"
import { env, waitUntil } from "cloudflare:workers"
import { isPublicPath, loginRedirect } from "#lib/domain/access.ts"
import { LOCALE_COOKIE, localeCookieOptions } from "#lib/domain/locale.ts"
import { canonicalRedirect } from "#lib/domain/origins.ts"
import { parseScheme, SCHEME_COOKIE, schemeClass } from "#lib/domain/scheme.ts"
import { siteStyleClass } from "#lib/domain/site-style.ts"
import { sessionCookie } from "#lib/domain/sessions.ts"
import { paraglideMiddleware } from "#lib/paraglide/server.js"
import { checkSession } from "#lib/server/auth/session.ts"
import { db } from "#lib/server/db/index.ts"
import { collectPushes } from "#lib/server/push/queue.ts"
import { sendPushes } from "#lib/server/push/send.ts"

/** Production answers on fredahead.party only; workers.dev redirects there. */
const canonicalHost: Handle = ({ event, resolve }) => {
  const target = canonicalRedirect(event.url, env.CANONICAL_ORIGIN)
  if (target) {
    return new Response(null, { status: 308, headers: { location: target } })
  }
  return resolve(event)
}

/**
 * Reads the session cookie into locals.user. Refreshes the cookie when the
 * session rolled forward (at most monthly).
 */
const session: Handle = async ({ event, resolve }) => {
  const cookie = sessionCookie(event.url.protocol === "https:")
  const check = await checkSession(
    db(),
    event.cookies.get(cookie.name),
    Date.now(),
  )

  if (check.status === "valid") {
    event.locals.user = check.user
    event.locals.sessionId = check.sessionId
    if (check.refreshed) {
      // Same token, fresh Max-Age. Set before resolve() so it's on the response.
      event.cookies.set(
        cookie.name,
        event.cookies.get(cookie.name)!,
        cookie.options,
      )
    }
  } else {
    event.locals.user = null
    event.locals.sessionId = null
    if (event.cookies.get(cookie.name)) {
      event.cookies.delete(cookie.name, {
        path: "/",
        secure: cookie.options.secure,
      })
    }
  }
  return resolve(event)
}

/**
 * Web Push: services name who should hear about what this request did
 * (wantPush); once the response is ready, those people's devices get an
 * empty push, after the response (waitUntil), never to the one who did it.
 * Only writes notify, so GETs skip the bookkeeping.
 */
const push: Handle = async ({ event, resolve }) => {
  if (event.request.method === "GET" || event.request.method === "HEAD")
    return resolve(event)
  const { value: response, recipients } = await collectPushes(() =>
    resolve(event),
  )
  const others = recipients.filter((id) => id !== event.locals.user?.id)
  if (others.length)
    waitUntil(
      sendPushes(db(), others)
        .then((result) => console.log("push", JSON.stringify(result)))
        .catch((error: unknown) => console.error("push failed", error)),
    )
  return response
}

/**
 * Members-only by default. Runs in the hook (not a layout load) so it also
 * covers form actions and +server endpoints.
 */
const guard: Handle = ({ event, resolve }) => {
  if (event.locals.user || isPublicPath(event.url.pathname))
    return resolve(event)

  // Plain Responses rather than thrown redirect()/error(), so the outer
  // securityHeaders hook still decorates them.
  const wantsPage =
    (event.request.method === "GET" || event.request.method === "HEAD") &&
    (event.request.headers.get("accept") ?? "").includes("text/html")
  if (wantsPage) {
    return new Response(null, {
      status: 303,
      headers: {
        location: loginRedirect(event.url.pathname, event.url.search),
      },
    })
  }
  return new Response("Not logged in", {
    status: 401,
    headers: { "content-type": "text/plain; charset=utf-8" },
  })
}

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

/**
 * Light or dark from the header toggle's cookie, and the member's site style
 * (Klistermärke or Portalen), on <html> before first paint.
 */
const scheme: Handle = ({ event, resolve }) => {
  const classes = [
    schemeClass(parseScheme(event.cookies.get(SCHEME_COOKIE))),
    siteStyleClass(event.locals.user?.siteStyle),
  ]
    .filter(Boolean)
    .join(" ")
  return resolve(event, {
    transformPageChunk: ({ html }) => html.replace("%fh.scheme%", classes),
  })
}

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

export const handle = sequence(
  canonicalHost,
  securityHeaders,
  session,
  push,
  guard,
  scheme,
  i18n,
)
