/**
 * Light or dark, chosen with the toggle in the account menu. Kept in a cookie only (no
 * database write), so the server can put the class on <html> before the
 * first paint. No cookie means "follow the device".
 */
export const SCHEME_COOKIE = "fh_scheme"

export const SCHEMES = ["light", "dark"] as const
export type Scheme = (typeof SCHEMES)[number]

/** Readable by the browser (not httpOnly): the toggle writes it without a request. */
export const schemeCookieOptions = {
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
  sameSite: "lax",
  httpOnly: false,
} as const

export function parseScheme(value: unknown): Scheme | null {
  return SCHEMES.includes(value as Scheme) ? (value as Scheme) : null
}

/** OPUI's class that pins a color scheme ("" follows the device). */
export function schemeClass(scheme: Scheme | null): string {
  return scheme ? `ui-${scheme}` : ""
}

/** What the toggle switches to from what is showing now. */
export function nextScheme(showing: Scheme): Scheme {
  return showing === "dark" ? "light" : "dark"
}
