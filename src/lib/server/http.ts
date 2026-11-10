import { type Cookies, json } from "@sveltejs/kit"
import { env } from "cloudflare:workers"
import { LOCALE_COOKIE, localeCookieOptions } from "#lib/domain/locale.ts"
import { relyingPartyFor } from "#lib/domain/origins.ts"
import { sessionCookie } from "#lib/domain/sessions.ts"

export function jsonError(
  status: number,
  error: string,
  extra: Record<string, unknown> = {},
) {
  return json({ error, ...extra }, { status })
}

export function isSecure(url: URL): boolean {
  return url.protocol === "https:"
}

/** The WebAuthn relying party for this request, or null if the origin isn't ours. */
export function relyingParty(url: URL) {
  return relyingPartyFor(url, env)
}

export function setSessionCookie(
  cookies: Cookies,
  url: URL,
  token: string,
): void {
  const cookie = sessionCookie(isSecure(url))
  cookies.set(cookie.name, token, cookie.options)
}

export function clearSessionCookie(cookies: Cookies, url: URL): void {
  const cookie = sessionCookie(isSecure(url))
  cookies.delete(cookie.name, { path: "/", secure: cookie.options.secure })
}

export function setLocaleCookie(cookies: Cookies, locale: string): void {
  cookies.set(LOCALE_COOKIE, locale, localeCookieOptions)
}
