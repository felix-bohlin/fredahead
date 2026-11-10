/** Devices that want pushes (Web Push subscriptions), per member. */
import { and, eq } from "drizzle-orm"
import type { Db } from "../db/client.ts"
import { pushSubscriptions } from "../db/schema.ts"

export type SubscriptionInput = {
  endpoint: string
  p256dh?: string | null
  auth?: string | null
}

/** A push service URL: https, not absurdly long. */
export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000) return false
  try {
    return new URL(value).protocol === "https:"
  } catch {
    return false
  }
}

/** Saves this device for this member (a device that switched member moves over). */
export async function saveSubscription(
  db: Db,
  userId: number,
  input: SubscriptionInput,
  now: number,
): Promise<boolean> {
  if (!isPushEndpoint(input.endpoint)) return false
  const keys = {
    p256dh:
      typeof input.p256dh === "string" ? input.p256dh.slice(0, 200) : null,
    auth: typeof input.auth === "string" ? input.auth.slice(0, 100) : null,
  }
  await db
    .insert(pushSubscriptions)
    .values({ endpoint: input.endpoint, userId, ...keys, createdAt: now })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId, ...keys },
    })
  return true
}

export async function removeSubscription(
  db: Db,
  userId: number,
  endpoint: string,
) {
  await db
    .delete(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.endpoint, endpoint),
        eq(pushSubscriptions.userId, userId),
      ),
    )
}

export async function deviceCount(db: Db, userId: number) {
  const rows = await db
    .select({ endpoint: pushSubscriptions.endpoint })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
  return rows.length
}
