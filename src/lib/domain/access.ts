/**
 * Which paths anyone may open without a session. Everything else needs a
 * logged-in, active member (enforced in hooks.server.ts, so it covers form
 * actions and endpoints too, not just page loads).
 */

const PUBLIC_EXACT = new Set([
  // Placeholder landing page until the feed takes over "/".
  "/",
  "/language",
  "/login",
  "/link",
  "/favicon.svg",
  "/manifest.webmanifest",
  "/robots.txt",
  // The service worker and the page it shows when there's no network.
  "/service-worker.js",
  "/offline.html",
  "/offline",
  // App icons (home screen, notifications).
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/apple-touch-icon.png",
])

const PUBLIC_PREFIXES = [
  "/invite/",
  "/claim/",
  // One-time admin login links.
  "/l/",
  "/api/auth/",
  "/api/device-link",
  // Developer-only routes guard themselves (404 in production).
  "/dev/",
  // Built assets (served by Workers Static Assets in production, Vite in dev).
  "/_app/",
]

export function isPublicPath(pathname: string): boolean {
  return (
    PUBLIC_EXACT.has(pathname) ||
    PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))
  )
}

/** Where to send someone who needs to log in, keeping where they were going. */
export function loginRedirect(pathname: string, search: string): string {
  const next = pathname + search
  return next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`
}
