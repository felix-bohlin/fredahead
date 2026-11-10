import { json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { readDeviceLinkCookie } from "#lib/server/device-link-cookie.ts"
import { isSecure } from "#lib/server/http.ts"
import { deviceLinkStatusFor } from "#lib/server/services/device-link.ts"
import type { RequestHandler } from "./$types"

/** The computer polls this until the phone decides. */
export const GET: RequestHandler = async ({ url, cookies, setHeaders }) => {
  setHeaders({ "cache-control": "no-store" })
  const mine = readDeviceLinkCookie(cookies, isSecure(url))
  if (!mine) return json({ status: "unknown" })
  return json({
    status: await deviceLinkStatusFor(db(), { ...mine, now: Date.now() }),
  })
}
