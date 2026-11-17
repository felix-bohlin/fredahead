/**
 * Account and login use cases. Each one reads what it needs, decides with
 * pure domain rules, then writes in a single D1 batch whose first statement
 * guards the precondition (see db/guard.ts), so concurrent requests can't
 * both use the same invite or link.
 *
 * WebAuthn verification happens in the routes; these functions receive the
 * already-verified credential, which keeps them testable against a real D1.
 */
import { and, desc, eq, isNull, sql } from "drizzle-orm"
import { newId } from "#lib/domain/ids.ts"
import {
  ADMIN_LINK_TRIES,
  ADMIN_LINK_TTL_MS,
  type OneTimeStatus,
  oneTimeStatus,
} from "#lib/domain/one-time.ts"
import { DAY } from "#lib/domain/time.ts"
import { passphraseHash, randomToken, sha256Hex } from "#lib/domain/tokens.ts"
import {
  normalizeDisplayName,
  normalizeUsername,
  usernameProblem,
} from "#lib/domain/usernames.ts"
import { newSession } from "../auth/session.ts"
import type { Db } from "../db/client.ts"
import {
  assertInBatch,
  isGuardFailure,
  isUniqueViolation,
} from "../db/guard.ts"
import {
  activities,
  adminLoginLinks,
  credentials,
  invites,
  notifications,
  sessions,
  users,
} from "../db/schema.ts"
import { wantPush } from "../push/queue.ts"

export interface VerifiedCredential {
  id: string
  /** COSE public key, base64url. */
  publicKey: string
  counter: number
  transports: string[] | null
  deviceType: string | null
  backedUp: boolean
  aaguid: string | null
  label: string | null
}

// ─── Invites ────────────────────────────────────────────────────────────────

export async function inviteInfo(db: Db, token: string, now: number) {
  const [row] = await db
    .select({
      usedAt: invites.usedAt,
      expiresAt: invites.expiresAt,
      inviterName: users.displayName,
    })
    .from(invites)
    .innerJoin(users, eq(users.id, invites.inviterId))
    .where(eq(invites.tokenHash, await sha256Hex(token)))
  return {
    status: oneTimeStatus(row ?? null, now),
    inviterName: row?.inviterName ?? null,
  }
}

export type SignUpProblem =
  | Exclude<OneTimeStatus, "ok">
  | "bad_name"
  | "bad_username"
  | "reserved_username"
  | "username_taken"

/** Checks a sign-up before the passkey ceremony starts, for early, friendly errors. */
export async function checkSignUp(
  db: Db,
  input: {
    inviteToken: string
    displayName: string
    username: string
    now: number
  },
): Promise<
  | { ok: true; inviteHash: string; displayName: string; username: string }
  | { ok: false; problem: SignUpProblem }
> {
  const inviteHash = await sha256Hex(input.inviteToken)
  const { status } = await inviteInfo(db, input.inviteToken, input.now)
  if (status !== "ok") return { ok: false, problem: status }

  const displayName = normalizeDisplayName(input.displayName)
  if (!displayName) return { ok: false, problem: "bad_name" }
  const username = normalizeUsername(input.username)
  const problem = usernameProblem(username)
  if (problem)
    return {
      ok: false,
      problem: problem === "reserved" ? "reserved_username" : "bad_username",
    }

  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
  if (taken) return { ok: false, problem: "username_taken" }

  return { ok: true, inviteHash, displayName, username }
}

export async function registerFromInvite(
  db: Db,
  input: {
    inviteHash: string
    displayName: string
    username: string
    handle: string
    credential: VerifiedCredential
    locale: "sv" | "en"
    uaLabel: string | null
    now: number
  },
): Promise<
  | { ok: true; userId: number; token: string; expiresAt: number }
  | { ok: false; problem: SignUpProblem }
> {
  const { now } = input
  const [invite] = await db
    .select()
    .from(invites)
    .where(eq(invites.tokenHash, input.inviteHash))
  const status = oneTimeStatus(invite ?? null, now)
  if (status !== "ok") return { ok: false, problem: status }

  const userId = newId(now)
  const session = await newSession(db, {
    userId,
    via: "invite",
    uaLabel: input.uaLabel,
    now,
  })

  try {
    await db.batch([
      assertInBatch(
        db,
        sql`EXISTS (SELECT 1 FROM invites WHERE token_hash = ${input.inviteHash} AND used_at IS NULL AND expires_at > ${now})`,
      ),
      db.insert(users).values({
        id: userId,
        username: input.username,
        displayName: input.displayName,
        webauthnHandle: input.handle,
        invitedBy: invite.inviterId,
        locale: input.locale,
        createdAt: now,
      }),
      db.insert(credentials).values({
        ...input.credential,
        userId,
        createdAt: now,
        lastUsedAt: now,
      }),
      db
        .update(invites)
        .set({ usedAt: now, usedBy: userId })
        .where(eq(invites.tokenHash, input.inviteHash)),
      session.insert,
      db.insert(activities).values({
        id: newId(now),
        kind: "joined",
        feedClass: "event",
        actorId: userId,
        targetUserId: invite.inviterId,
        createdAt: now,
        updatedAt: now,
      }),
      db.insert(notifications).values({
        id: newId(now),
        recipientId: invite.inviterId,
        kind: "joined_via_invite",
        groupKey: `joined:${userId}`,
        actorId: userId,
        createdAt: now,
        updatedAt: now,
      }),
    ])
    wantPush([invite.inviterId])
  } catch (error) {
    if (isGuardFailure(error)) {
      const [again] = await db
        .select()
        .from(invites)
        .where(eq(invites.tokenHash, input.inviteHash))
      const problem = oneTimeStatus(again ?? null, now)
      return { ok: false, problem: problem === "ok" ? "used" : problem }
    }
    if (isUniqueViolation(error, "users.username"))
      return { ok: false, problem: "username_taken" }
    throw error
  }
  return {
    ok: true,
    userId,
    token: session.token,
    expiresAt: session.expiresAt,
  }
}

// ─── Passkey login ──────────────────────────────────────────────────────────

export async function credentialForLogin(db: Db, credentialId: string) {
  const [row] = await db
    .select({
      id: credentials.id,
      publicKey: credentials.publicKey,
      counter: credentials.counter,
      transports: credentials.transports,
      lastUsedAt: credentials.lastUsedAt,
      userId: users.id,
      userStatus: users.status,
      locale: users.locale,
    })
    .from(credentials)
    .innerJoin(users, eq(users.id, credentials.userId))
    .where(eq(credentials.id, credentialId))
  return row ?? null
}

/** After a verified assertion: start a session; touch the credential only when it changed. */
export async function completePasskeyLogin(
  db: Db,
  input: {
    credentialId: string
    userId: number
    previousCounter: number
    newCounter: number
    lastUsedAt: number | null
    uaLabel: string | null
    now: number
  },
) {
  const { now } = input
  const session = await newSession(db, {
    userId: input.userId,
    via: "passkey",
    uaLabel: input.uaLabel,
    now,
  })
  const counterChanged =
    input.newCounter !== 0 && input.newCounter !== input.previousCounter
  const stale = input.lastUsedAt === null || now - input.lastUsedAt > DAY
  if (counterChanged || stale) {
    await db.batch([
      session.insert,
      db
        .update(credentials)
        .set({ counter: input.newCounter, lastUsedAt: now })
        .where(eq(credentials.id, input.credentialId)),
    ])
  } else {
    await session.insert
  }
  return { token: session.token, expiresAt: session.expiresAt }
}

// ─── Admin login links ──────────────────────────────────────────────────────

export async function createAdminLink(
  db: Db,
  input: { userId: number; createdBy: number | null; now: number },
): Promise<string> {
  const token = randomToken()
  await db.insert(adminLoginLinks).values({
    tokenHash: await sha256Hex(token),
    userId: input.userId,
    createdBy: input.createdBy,
    createdAt: input.now,
    expiresAt: input.now + ADMIN_LINK_TTL_MS,
  })
  return token
}

export async function adminLinkInfo(db: Db, token: string, now: number) {
  const [row] = await db
    .select({
      usedAt: adminLoginLinks.usedAt,
      expiresAt: adminLoginLinks.expiresAt,
      passphraseHash: adminLoginLinks.passphraseHash,
      displayName: users.displayName,
      userStatus: users.status,
    })
    .from(adminLoginLinks)
    .innerJoin(users, eq(users.id, adminLoginLinks.userId))
    .where(eq(adminLoginLinks.tokenHash, await sha256Hex(token)))
  const status = oneTimeStatus(row ?? null, now)
  return {
    status:
      status === "ok" && row?.userStatus !== "active"
        ? ("unknown" as const)
        : status,
    displayName: row?.displayName ?? null,
    needsPassphrase: row?.passphraseHash != null,
  }
}

export async function consumeAdminLink(
  db: Db,
  input: {
    token: string
    passphrase?: string | null
    uaLabel: string | null
    now: number
  },
): Promise<
  | { ok: true; userId: number; token: string; locale: "sv" | "en" }
  | { ok: false; problem: OneTimeStatus }
  | { ok: false; problem: "passphrase"; triesLeft: number }
> {
  const { now } = input
  const tokenHash = await sha256Hex(input.token)
  const [link] = await db
    .select()
    .from(adminLoginLinks)
    .where(eq(adminLoginLinks.tokenHash, tokenHash))
  const status = oneTimeStatus(link ?? null, now)
  if (status !== "ok") return { ok: false, problem: status }

  if (link.passphraseHash !== null) {
    const given = input.passphrase?.trim() ?? ""
    // An empty field isn't a try.
    if (!given)
      return {
        ok: false,
        problem: "passphrase",
        triesLeft: ADMIN_LINK_TRIES - link.failedAttempts,
      }
    if ((await passphraseHash(input.token, given)) !== link.passphraseHash) {
      // Counted in one statement, so parallel guesses can't share a try; the
      // last allowed one uses the link up.
      const [after] = await db
        .update(adminLoginLinks)
        .set({
          failedAttempts: sql`${adminLoginLinks.failedAttempts} + 1`,
          usedAt: sql`CASE WHEN ${adminLoginLinks.failedAttempts} + 1 >= ${ADMIN_LINK_TRIES} THEN ${now} ELSE NULL END`,
        })
        .where(
          and(
            eq(adminLoginLinks.tokenHash, tokenHash),
            isNull(adminLoginLinks.usedAt),
          ),
        )
        .returning({
          failedAttempts: adminLoginLinks.failedAttempts,
          usedAt: adminLoginLinks.usedAt,
        })
      if (!after || after.usedAt !== null) return { ok: false, problem: "used" }
      return {
        ok: false,
        problem: "passphrase",
        triesLeft: ADMIN_LINK_TRIES - after.failedAttempts,
      }
    }
  }

  const session = await newSession(db, {
    userId: link.userId,
    via: "admin_link",
    uaLabel: input.uaLabel,
    now,
  })
  try {
    await db.batch([
      assertInBatch(
        db,
        sql`EXISTS (
          SELECT 1 FROM admin_login_links l JOIN users u ON u.id = l.user_id
          WHERE l.token_hash = ${tokenHash} AND l.used_at IS NULL AND l.expires_at > ${now}
            AND u.status = 'active'
        )`,
      ),
      db
        .update(adminLoginLinks)
        .set({ usedAt: now })
        .where(eq(adminLoginLinks.tokenHash, tokenHash)),
      session.insert,
    ])
  } catch (error) {
    if (isGuardFailure(error)) return { ok: false, problem: "used" }
    throw error
  }
  const [user] = await db
    .select({ locale: users.locale })
    .from(users)
    .where(eq(users.id, link.userId))
  return {
    ok: true,
    userId: link.userId,
    token: session.token,
    locale: user?.locale ?? "sv",
  }
}

// ─── Managing passkeys and sessions ─────────────────────────────────────────

export async function userHandle(db: Db, userId: number) {
  const [row] = await db
    .select({
      handle: users.webauthnHandle,
      username: users.username,
      displayName: users.displayName,
    })
    .from(users)
    .where(eq(users.id, userId))
  return row ?? null
}

export function listCredentials(db: Db, userId: number) {
  return db
    .select({
      id: credentials.id,
      label: credentials.label,
      backedUp: credentials.backedUp,
      transports: credentials.transports,
      createdAt: credentials.createdAt,
      lastUsedAt: credentials.lastUsedAt,
    })
    .from(credentials)
    .where(eq(credentials.userId, userId))
    .orderBy(credentials.createdAt)
}

export async function addCredential(
  db: Db,
  userId: number,
  credential: VerifiedCredential,
  now: number,
) {
  await db
    .insert(credentials)
    .values({ ...credential, userId, createdAt: now, lastUsedAt: now })
}

/** Removes a passkey, but never the last one (you'd be locked out). */
export async function removeCredential(
  db: Db,
  userId: number,
  credentialId: string,
): Promise<"removed" | "last" | "not_found"> {
  const [own] = await db
    .select({ id: credentials.id })
    .from(credentials)
    .where(
      and(eq(credentials.id, credentialId), eq(credentials.userId, userId)),
    )
  if (!own) return "not_found"
  try {
    await db.batch([
      assertInBatch(
        db,
        sql`(SELECT COUNT(*) FROM credentials WHERE user_id = ${userId}) > 1`,
      ),
      db
        .delete(credentials)
        .where(
          and(eq(credentials.id, credentialId), eq(credentials.userId, userId)),
        ),
    ])
  } catch (error) {
    if (isGuardFailure(error)) return "last"
    throw error
  }
  return "removed"
}

export function listSessions(db: Db, userId: number) {
  return db
    .select({
      id: sessions.id,
      uaLabel: sessions.uaLabel,
      createdVia: sessions.createdVia,
      createdAt: sessions.createdAt,
    })
    .from(sessions)
    .where(eq(sessions.userId, userId))
    .orderBy(desc(sessions.createdAt))
}

/** Members an admin can make a login link for. */
export function activeMembers(db: Db) {
  return db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
    })
    .from(users)
    .where(eq(users.status, "active"))
    .orderBy(users.displayName)
}
