import { and, desc, eq, isNull } from "drizzle-orm"
import { INVITE_TTL_MS, oneTimeStatus } from "#lib/domain/one-time.ts"
import { randomToken, sha256Hex } from "#lib/domain/tokens.ts"
import type { Db } from "../db/client.ts"
import { invites, users } from "../db/schema.ts"

export async function createInvite(
  db: Db,
  input: { inviterId: number; note: string | null; now: number },
) {
  const token = randomToken()
  await db.insert(invites).values({
    tokenHash: await sha256Hex(token),
    inviterId: input.inviterId,
    note: input.note,
    createdAt: input.now,
    expiresAt: input.now + INVITE_TTL_MS,
  })
  return token
}

/** Your invites, newest first. Only hashes are stored, so links can't be shown again. */
export async function myInvites(db: Db, inviterId: number, now: number) {
  const rows = await db
    .select({
      tokenHash: invites.tokenHash,
      note: invites.note,
      createdAt: invites.createdAt,
      expiresAt: invites.expiresAt,
      usedAt: invites.usedAt,
      usedByName: users.displayName,
      usedByUsername: users.username,
    })
    .from(invites)
    .leftJoin(users, eq(users.id, invites.usedBy))
    .where(eq(invites.inviterId, inviterId))
    .orderBy(desc(invites.createdAt))
  return rows.map((row) => ({ ...row, status: oneTimeStatus(row, now) }))
}

/** Stops an unused invite from working. */
export async function revokeInvite(
  db: Db,
  input: { inviterId: number; tokenHash: string; now: number },
) {
  await db
    .update(invites)
    .set({ expiresAt: input.now })
    .where(
      and(
        eq(invites.tokenHash, input.tokenHash),
        eq(invites.inviterId, input.inviterId),
        isNull(invites.usedAt),
      ),
    )
}
