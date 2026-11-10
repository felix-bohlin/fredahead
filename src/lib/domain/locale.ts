/** Cookie that remembers the chosen language. Must match the Paraglide plugin's cookieName. */
export const LOCALE_COOKIE = "fh_lang"

/** Readable by the browser runtime (not httpOnly) so client and server agree. */
export const localeCookieOptions = {
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
  sameSite: "lax",
  httpOnly: false,
} as const
