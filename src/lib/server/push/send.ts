/**
 * Sending pushes. They carry no payload: an empty push needs no per-message
 * encryption (RFC 8291 would mean an ECDH key agreement and AES-GCM per
 * device), only the VAPID header, so a group chat message to 29 people
 * stays far under the Workers free plan's 10 ms of CPU. The service worker
 * then asks /api/push/summary what's new and shows that.
 */
import { eq, inArray } from "drizzle-orm"
import type { Db } from "../db/client.ts"
import { pushSubscriptions } from "../db/schema.ts"
import { vapid, vapidAuthorization } from "./vapid.ts"

export type Fetch = (input: string, init: RequestInit) => Promise<Response>

/** How long a push service keeps trying a device that's off. */
const TTL_S = 24 * 60 * 60

export async function sendPushes(
  db: Db,
  userIds: number[],
  options: { fetch?: Fetch; now?: number } = {},
): Promise<{ sent: number; gone: number; failed: number }> {
  const result = { sent: 0, gone: 0, failed: 0 }
  if (!userIds.length) return result
  const devices = await db
    .select({ endpoint: pushSubscriptions.endpoint })
    .from(pushSubscriptions)
    .where(inArray(pushSubscriptions.userId, userIds))
  if (!devices.length) return result
  const key = await vapid(db)
  const send = options.fetch ?? ((input, init) => fetch(input, init))
  const gone: string[] = []
  await Promise.all(
    devices.map(async ({ endpoint }) => {
      try {
        const response = await send(endpoint, {
          method: "POST",
          headers: {
            authorization: await vapidAuthorization(key, endpoint, options.now),
            ttl: String(TTL_S),
            urgency: "normal",
            "content-length": "0",
          },
        })
        // 404/410: the browser dropped the subscription; forget it.
        if (response.status === 404 || response.status === 410) {
          gone.push(endpoint)
          result.gone++
        } else if (response.ok) result.sent++
        else result.failed++
      } catch {
        result.failed++
      }
    }),
  )
  for (const endpoint of gone)
    await db
      .delete(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, endpoint))
  return result
}
