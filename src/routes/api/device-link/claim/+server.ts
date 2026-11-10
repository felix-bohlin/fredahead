import { json } from "@sveltejs/kit"
import { isSameOriginRequest } from "#lib/domain/origins.ts"
import { deviceLabel } from "#lib/domain/ua.ts"
import { db } from "#lib/server/db/index.ts"
import {
  clearDeviceLinkCookie,
  readDeviceLinkCookie,
} from "#lib/server/device-link-cookie.ts"
import {
  isSecure,
  jsonError,
  setLocaleCookie,
  setSessionCookie,
} from "#lib/server/http.ts"
import { claimDeviceLink } from "#lib/server/services/device-link.ts"
import type { RequestHandler } from "./$types"

/** Once approved, the computer swaps its poll secret for a session. */
export const POST: RequestHandler = async ({ request, url, cookies }) => {
  if (!isSameOriginRequest(request, url)) return jsonError(403, "origin")
  const secure = isSecure(url)
  const mine = readDeviceLinkCookie(cookies, secure)
  if (!mine) return jsonError(400, "unknown")
  const result = await claimDeviceLink(db(), {
    ...mine,
    uaLabel: deviceLabel(request.headers.get("user-agent")),
    now: Date.now(),
  })
  if (!result.ok) return jsonError(409, result.problem)
  clearDeviceLinkCookie(cookies, secure)
  setSessionCookie(cookies, url, result.token)
  setLocaleCookie(cookies, result.locale)
  // Offer to save a passkey on this computer right away.
  return json({ redirect: "/settings/security?new=1" })
}
