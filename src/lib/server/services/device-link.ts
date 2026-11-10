/**
 * Storage side of "log in with your phone" (rules in domain/device-link.ts).
 */
import { and, count, eq, gt, sql } from "drizzle-orm"
import {
  DEVICE_LINK_RATE_LIMIT,
  DEVICE_LINK_RATE_WINDOW_MS,
  DEVICE_LINK_TTL_MS,
  type DeviceLinkStatus,
  deviceLinkStatus,
  newCode,
} from "#lib/domain/device-link.ts"
import { newId } from "#lib/domain/ids.ts"
import { randomToken, sha256Hex } from "#lib/domain/tokens.ts"
import { newSession } from "../auth/session.ts"
import type { Db } from "../db/client.ts"
import {
  assertInBatch,
  isGuardFailure,
  isUniqueViolation,
} from "../db/guard.ts"
import { deviceLinks, notifications, users } from "../db/schema.ts"

export async function createDeviceLink(
  db: Db,
  input: {
    now: number
    requesterLabel: string | null
    requesterGeo: string | null
    ip: string | null
  },
): Promise<
  | {
      ok: true
      id: string
      code: string
      pollSecret: string
      expiresAt: number
    }
  | { ok: false; problem: "rate_limited" }
> {
  const { now } = input
  const ipHash = input.ip ? await sha256Hex(`device-link:${input.ip}`) : null
  if (ipHash) {
    const [recent] = await db
      .select({ n: count() })
      .from(deviceLinks)
      .where(
        and(
          eq(deviceLinks.ipHash, ipHash),
          gt(deviceLinks.createdAt, now - DEVICE_LINK_RATE_WINDOW_MS),
        ),
      )
    if (recent.n >= DEVICE_LINK_RATE_LIMIT)
      return { ok: false, problem: "rate_limited" }
  }

  const pollSecret = randomToken()
  const pollSecretHash = await sha256Hex(pollSecret)
  // Codes are unique among pending links (partial index); retry on a clash.
  for (let attempt = 0; attempt < 5; attempt++) {
    const id = randomToken(16)
    const code = newCode()
    try {
      await db.insert(deviceLinks).values({
        id,
        code,
        pollSecretHash,
        requesterLabel: input.requesterLabel,
        requesterGeo: input.requesterGeo,
        ipHash,
        createdAt: now,
        expiresAt: now + DEVICE_LINK_TTL_MS,
      })
      return {
        ok: true,
        id,
        code,
        pollSecret,
        expiresAt: now + DEVICE_LINK_TTL_MS,
      }
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      // An old pending row may hold the code: expire stale ones, then retry.
      await db
        .update(deviceLinks)
        .set({ status: "denied" })
        .where(
          and(
            eq(deviceLinks.code, code),
            eq(deviceLinks.status, "pending"),
            sql`${deviceLinks.expiresAt} <= ${now}`,
          ),
        )
    }
  }
  throw new Error("Couldn't find a free device-link code")
}

/** For the phone: the pending request behind a code, if any. */
export async function pendingDeviceLink(db: Db, code: string, now: number) {
  const [link] = await db
    .select()
    .from(deviceLinks)
    .where(and(eq(deviceLinks.code, code), eq(deviceLinks.status, "pending")))
  if (!link || deviceLinkStatus(link, now) !== "pending") return null
  return {
    code: link.code,
    requesterLabel: link.requesterLabel,
    requesterGeo: link.requesterGeo,
    createdAt: link.createdAt,
    expiresAt: link.expiresAt,
  }
}

export async function decideDeviceLink(
  db: Db,
  input: { code: string; approverId: number; approve: boolean; now: number },
): Promise<"approved" | "denied" | "gone"> {
  const { now } = input
  const pending = sql`EXISTS (SELECT 1 FROM device_links WHERE code = ${input.code} AND status = 'pending' AND expires_at > ${now})`
  try {
    if (input.approve) {
      await db.batch([
        assertInBatch(db, pending),
        db
          .update(deviceLinks)
          .set({
            status: "approved",
            approvedBy: input.approverId,
            approvedAt: now,
          })
          .where(
            and(
              eq(deviceLinks.code, input.code),
              eq(deviceLinks.status, "pending"),
            ),
          ),
        // An audit trail on the approving phone: "you logged in on a new device".
        db.insert(notifications).values({
          id: newId(now),
          recipientId: input.approverId,
          kind: "new_login",
          groupKey: `new_login:${now}`,
          createdAt: now,
          updatedAt: now,
        }),
      ])
    } else {
      await db.batch([
        assertInBatch(db, pending),
        db
          .update(deviceLinks)
          .set({ status: "denied" })
          .where(
            and(
              eq(deviceLinks.code, input.code),
              eq(deviceLinks.status, "pending"),
            ),
          ),
      ])
    }
  } catch (error) {
    if (isGuardFailure(error)) return "gone"
    throw error
  }
  return input.approve ? "approved" : "denied"
}

/** For the computer: has my code been approved yet? Needs the poll secret. */
export async function deviceLinkStatusFor(
  db: Db,
  input: { id: string; pollSecret: string; now: number },
): Promise<DeviceLinkStatus | "unknown"> {
  const [link] = await db
    .select()
    .from(deviceLinks)
    .where(eq(deviceLinks.id, input.id))
  if (!link || link.pollSecretHash !== (await sha256Hex(input.pollSecret)))
    return "unknown"
  return deviceLinkStatus(link, input.now)
}

/** For the computer, once approved: exchange the poll secret for a session (once). */
export async function claimDeviceLink(
  db: Db,
  input: {
    id: string
    pollSecret: string
    uaLabel: string | null
    now: number
  },
): Promise<
  | { ok: true; token: string; userId: number; locale: "sv" | "en" }
  | { ok: false; problem: DeviceLinkStatus | "unknown" }
> {
  const { now } = input
  const [link] = await db
    .select()
    .from(deviceLinks)
    .where(eq(deviceLinks.id, input.id))
  const secretHash = await sha256Hex(input.pollSecret)
  if (!link || link.pollSecretHash !== secretHash)
    return { ok: false, problem: "unknown" }
  const status = deviceLinkStatus(link, now)
  if (status !== "approved" || link.approvedBy === null)
    return { ok: false, problem: status }

  const session = await newSession(db, {
    userId: link.approvedBy,
    via: "device_link",
    uaLabel: input.uaLabel,
    now,
  })
  try {
    await db.batch([
      assertInBatch(
        db,
        sql`EXISTS (
          SELECT 1 FROM device_links d JOIN users u ON u.id = d.approved_by
          WHERE d.id = ${input.id} AND d.status = 'approved' AND d.expires_at > ${now}
            AND d.poll_secret_hash = ${secretHash} AND u.status = 'active'
        )`,
      ),
      db
        .update(deviceLinks)
        .set({ status: "consumed", consumedAt: now })
        .where(eq(deviceLinks.id, input.id)),
      session.insert,
    ])
  } catch (error) {
    if (isGuardFailure(error)) return { ok: false, problem: "consumed" }
    throw error
  }
  const [user] = await db
    .select({ locale: users.locale })
    .from(users)
    .where(eq(users.id, link.approvedBy))
  return {
    ok: true,
    token: session.token,
    userId: link.approvedBy,
    locale: user?.locale ?? "sv",
  }
}

/** Who approved, for the computer's welcome. */
export async function approverName(db: Db, userId: number) {
  const [row] = await db
    .select({ displayName: users.displayName })
    .from(users)
    .where(eq(users.id, userId))
  return row?.displayName ?? null
}
