/**
 * Allowed-origin handling for CSRF checks, WebAuthn and the canonical-host
 * redirect. ORIGINS is a comma-separated list of exact origins or wildcards
 * that stand for exactly one DNS label:
 * - "https://*.fredahead.party" matches https://pr-12.fredahead.party
 *   (Worker Previews on the custom domain)
 * - "https://*-fredahead.felix-bohlin.workers.dev" matches
 *   https://pr-12-fredahead.felix-bohlin.workers.dev
 */

export function parseOrigins(list: string): string[] {
  return list
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
}

const LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/

export function isAllowedOrigin(origin: string, patterns: string[]): boolean {
  let url: URL
  try {
    url = new URL(origin)
  } catch {
    return false
  }
  // Must be a bare origin: no path, query, credentials or fragment.
  if (url.origin !== origin) return false

  return patterns.some((pattern) => {
    const wildcard = pattern.match(/^(https?):\/\/\*([.-])(.+)$/)
    if (!wildcard) return pattern === origin
    const [, scheme, separator, suffix] = wildcard
    if (url.protocol !== `${scheme}:` || url.port) return false
    if (!url.hostname.endsWith(separator + suffix)) return false
    const label = url.hostname.slice(0, -(separator.length + suffix.length))
    return LABEL.test(label)
  })
}

/**
 * Where to send a request that arrived on a non-canonical host (e.g. the
 * workers.dev URL in production), or null to serve it as is. Local hosts are
 * never redirected.
 */
export function canonicalRedirect(
  url: URL,
  canonicalOrigin: string,
): string | null {
  if (!canonicalOrigin || url.origin === canonicalOrigin) return null
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return null
  return canonicalOrigin + url.pathname + url.search
}

/**
 * The WebAuthn relying party for a request: its origin must be allowed, and
 * the RP ID is the configured one or, if empty (previews), the hostname.
 * Null means "refuse": the request came from somewhere we don't serve.
 */
export function relyingPartyFor(
  url: URL,
  config: { ORIGINS: string; RP_ID: string },
): { origin: string; rpID: string } | null {
  if (!isAllowedOrigin(url.origin, parseOrigins(config.ORIGINS))) return null
  return { origin: url.origin, rpID: config.RP_ID || url.hostname }
}

/** For JSON endpoints: SvelteKit's CSRF check only covers form posts. */
export function isSameOriginRequest(request: Request, url: URL): boolean {
  return request.headers.get("origin") === url.origin
}
