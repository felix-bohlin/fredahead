import { json } from "@sveltejs/kit"
import { formatCode } from "#lib/domain/device-link.ts"
import { isSameOriginRequest } from "#lib/domain/origins.ts"
import { deviceLabel } from "#lib/domain/ua.ts"
import { db } from "#lib/server/db/index.ts"
import { setDeviceLinkCookie } from "#lib/server/device-link-cookie.ts"
import { isSecure, jsonError } from "#lib/server/http.ts"
import { createDeviceLink } from "#lib/server/services/device-link.ts"
import type { RequestHandler } from "./$types"

/** The computer asks for a code. */
export const POST: RequestHandler = async ({
  request,
  url,
  cookies,
  getClientAddress,
}) => {
  if (!isSameOriginRequest(request, url)) return jsonError(403, "origin")
  const cf = (request as Request & { cf?: { city?: string; country?: string } })
    .cf
  let ip: string | null = null
  try {
    ip = getClientAddress() || null
  } catch {
    ip = null
  }
  const link = await createDeviceLink(db(), {
    now: Date.now(),
    requesterLabel: deviceLabel(request.headers.get("user-agent")),
    requesterGeo: [cf?.city, cf?.country].filter(Boolean).join(", ") || null,
    ip,
  })
  if (!link.ok) return jsonError(429, link.problem)
  setDeviceLinkCookie(cookies, isSecure(url), link.id, link.pollSecret)
  return json({
    code: formatCode(link.code),
    approveUrl: `${url.origin}/approve/${link.code}`,
    expiresAt: link.expiresAt,
  })
}
