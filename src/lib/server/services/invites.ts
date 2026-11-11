import {
  and,
  asc,
  desc,
  eq,
  isNotNull,
  isNull,
  ne,
  type SQL,
  sql,
} from "drizzle-orm"
import { newId } from "#lib/domain/ids.ts"
import {
  DEFAULT_INVITE_LIMIT,
  INVITE_GRANT,
  invitesLeft,
} from "#lib/domain/limits.ts"
import { INVITE_TTL_MS, oneTimeStatus } from "#lib/domain/one-time.ts"
import { randomToken, sha256Hex } from "#lib/domain/tokens.ts"
import { wantPush } from "../push/queue.ts"
import type { Db } from "../db/client.ts"
import { assertInBatch, isGuardFailure } from "../db/guard.ts"
import { invites, notifications, users } from "../db/schema.ts"

/** SQL: invites of `inviterId` that are pending or accepted (revoked and expired ones are free again). */
const inUseSql = (inviterId: number | SQL, now: number) =>
  sql<number>`(SELECT count(*) FROM invites i WHERE i.inviter_id = ${inviterId} AND (i.used_at IS NOT NULL OR i.expires_at > ${now}))`

/**
 * Makes an invite link, unless the member has used up their allowance
 * (domain/limits.ts; admins have none). The check is in the same batch as
 * the insert, so two quick clicks can't go over.
 */
export async function createInvite(
  db: Db,
  input: { inviterId: number; note: string | null; now: number },
): Promise<{ ok: true; token: string } | { ok: false; problem: "limit" }> {
  const token = randomToken()
  try {
    await db.batch([
      assertInBatch(
        db,
        sql`EXISTS (SELECT 1 FROM users u WHERE u.id = ${input.inviterId} AND (u.role = 'admin' OR ${inUseSql(input.inviterId, input.now)} < coalesce(u.invite_limit, ${DEFAULT_INVITE_LIMIT})))`,
      ),
      db.insert(invites).values({
        tokenHash: await sha256Hex(token),
        inviterId: input.inviterId,
        note: input.note,
        createdAt: input.now,
        expiresAt: input.now + INVITE_TTL_MS,
      }),
    ])
  } catch (error) {
    if (isGuardFailure(error)) return { ok: false, problem: "limit" }
    throw error
  }
  return { ok: true, token }
}

/** How many invites the member has left (Infinity for admins), and whether they've asked for more. */
export async function inviteAllowance(
  db: Db,
  input: { userId: number; isAdmin: boolean; now: number },
) {
  const [row] = await db
    .select({
      limit: users.inviteLimit,
      requestedAt: users.invitesRequestedAt,
      inUse: inUseSql(input.userId, input.now),
    })
    .from(users)
    .where(eq(users.id, input.userId))
  return {
    left: invitesLeft({
      isAdmin: input.isAdmin,
      inUse: row?.inUse ?? 0,
      limit: row?.limit ?? null,
    }),
    requested: row?.requestedAt != null,
  }
}

/**
 * A member who has used all their invites asks for more: every admin gets a
 * notification (one per member, so asking twice doesn't pile up).
 */
export async function requestMoreInvites(
  db: Db,
  input: { userId: number; now: number },
): Promise<"requested" | "already"> {
  const [me] = await db
    .select({ requestedAt: users.invitesRequestedAt })
    .from(users)
    .where(eq(users.id, input.userId))
  if (me?.requestedAt != null) return "already"
  const admins = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.role, "admin"),
        eq(users.status, "active"),
        ne(users.id, input.userId),
      ),
    )
  await db.batch([
    db
      .update(users)
      .set({ invitesRequestedAt: input.now })
      .where(eq(users.id, input.userId)),
    ...admins.map((admin, i) =>
      db
        .insert(notifications)
        .values({
          id: newId(input.now + i),
          recipientId: admin.id,
          kind: "invite_request",
          groupKey: `invite_request:${input.userId}`,
          actorId: input.userId,
          createdAt: input.now,
          updatedAt: input.now,
        })
        .onConflictDoUpdate({
          target: [notifications.recipientId, notifications.groupKey],
          set: { readAt: null, updatedAt: input.now },
        }),
    ),
  ])
  wantPush(admins.map((admin) => admin.id))
  return "requested"
}

/** Admin view: who has asked for more invites, oldest request first, with their usage. */
export async function inviteRequests(db: Db, now: number) {
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      limit: users.inviteLimit,
      requestedAt: users.invitesRequestedAt,
      inUse: inUseSql(sql`${users.id}`, now),
    })
    .from(users)
    .where(and(isNotNull(users.invitesRequestedAt), eq(users.status, "active")))
    .orderBy(asc(users.invitesRequestedAt))
  return rows.map((row) => ({
    ...row,
    limit: row.limit ?? DEFAULT_INVITE_LIMIT,
  }))
}

/**
 * An admin answers a request: approving raises the member's allowance by
 * INVITE_GRANT (from what they use now, if that's higher) and tells them.
 */
export async function answerInviteRequest(
  db: Db,
  input: { userId: number; approve: boolean; now: number },
): Promise<"approved" | "declined" | "not_found"> {
  const [member] = await db
    .select({ requestedAt: users.invitesRequestedAt })
    .from(users)
    .where(eq(users.id, input.userId))
  if (member?.requestedAt == null) return "not_found"
  const clearRequest = db
    .delete(notifications)
    .where(
      and(
        eq(notifications.kind, "invite_request"),
        eq(notifications.groupKey, `invite_request:${input.userId}`),
      ),
    )
  if (!input.approve) {
    await db.batch([
      db
        .update(users)
        .set({ invitesRequestedAt: null })
        .where(eq(users.id, input.userId)),
      clearRequest,
    ])
    return "declined"
  }
  await db.batch([
    db
      .update(users)
      .set({
        invitesRequestedAt: null,
        inviteLimit: sql`max(coalesce(${users.inviteLimit}, ${DEFAULT_INVITE_LIMIT}), ${inUseSql(input.userId, input.now)}) + ${INVITE_GRANT}`,
      })
      .where(eq(users.id, input.userId)),
    clearRequest,
    db.insert(notifications).values({
      id: newId(input.now),
      recipientId: input.userId,
      kind: "invites_granted",
      groupKey: `invites_granted:${input.now}`,
      data: { count: INVITE_GRANT },
      createdAt: input.now,
      updatedAt: input.now,
    }),
  ])
  wantPush([input.userId])
  return "approved"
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
