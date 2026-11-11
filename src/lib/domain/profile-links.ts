/** Which links point at someone's profile (the ones that get a hover card). */

/** The username a link's URL points at, if it's a profile (`/u/anna`), else null. */
export function profileUsername(url: URL, origin: string): string | null {
  if (url.origin !== origin) return null
  const match = /^\/u\/([^/]+)\/?$/.exec(url.pathname)
  if (!match) return null
  try {
    return decodeURIComponent(match[1])
  } catch {
    return null
  }
}
