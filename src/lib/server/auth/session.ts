/**
 * Server-side sessions. The cookie holds a random token; D1 stores only its
 * SHA-256. Sessions last a year and roll forward at most once a month
 * (domain/sessions.ts), so a normal request costs one indexed read, and
 * often none thanks to a short per-isolate cache.
 */
import { and, eq, ne } from "drizzle-orm"
import {
  type SessionVia,
  sessionExpiry,
  sessionState,
} from "#lib/domain/sessions.ts"
import {
  isWellFormedToken,
  randomToken,
  sha256Hex,
} from "#lib/domain/tokens.ts"
import type { Db } from "../db/client.ts"
import { sessions, users } from "../db/schema.ts"

export interface SessionUser {
  id: number
  username: string
  displayName: string
  role: "member" | "admin"
  status: "placeholder" | "active" | "deleted"
  locale: "sv" | "en"
  isBirthdayPerson: boolean
  avatarKey: string | null
  /** The site's look for this member (domain/site-style.ts). */
  siteStyle: "sticker" | "portal"
}

interface CachedSession {
  user: SessionUser
  expiresAt: number
  cachedAt: number
}

/** Short on purpose: a logout or account deletion takes effect everywhere within it. */
const CACHE_TTL_MS = 60_000
const CACHE_MAX = 500
const cache = new Map<string, CachedSession>()

export function clearSessionCache(): void {
  cache.clear()
}

/** Drops a member's cached sessions (in this isolate) after their account changed. */
export function forgetCachedUser(userId: number): void {
  for (const [key, entry] of cache)
    if (entry.user.id === userId) cache.delete(key)
}

/**
 * Builds the insert for a new session without running it, so callers can put
 * it in the same D1 batch as the rest of a sign-up or login.
 */
export async function newSession(
  db: Db,
  input: {
    userId: number
    via: SessionVia
    uaLabel?: string | null
    now: number
  },
) {
  const token = randomToken()
  const expiresAt = sessionExpiry(input.now)
  const insert = db.insert(sessions).values({
    id: await sha256Hex(token),
    userId: input.userId,
    createdVia: input.via,
    uaLabel: input.uaLabel ?? null,
    createdAt: input.now,
    expiresAt,
  })
  return { token, expiresAt, insert }
}

export type SessionCheck =
  | { status: "none" }
  | {
      status: "valid"
      user: SessionUser
      sessionId: string
      expiresAt: number
      refreshed: boolean
    }

export async function checkSession(
  db: Db,
  token: string | undefined,
  now: number,
): Promise<SessionCheck> {
  if (!isWellFormedToken(token)) return { status: "none" }
  const sessionId = await sha256Hex(token)

  const cached = cache.get(sessionId)
  if (
    cached &&
    now - cached.cachedAt < CACHE_TTL_MS &&
    sessionState(cached.expiresAt, now) === "valid"
  ) {
    return {
      status: "valid",
      user: cached.user,
      sessionId,
      expiresAt: cached.expiresAt,
      refreshed: false,
    }
  }

  const [row] = await db
    .select({
      expiresAt: sessions.expiresAt,
      user: {
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        role: users.role,
        status: users.status,
        locale: users.locale,
        isBirthdayPerson: users.isBirthdayPerson,
        avatarKey: users.avatarKey,
        siteStyle: users.siteStyle,
      },
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, sessionId))

  if (!row) {
    cache.delete(sessionId)
    return { status: "none" }
  }

  const state = sessionState(row.expiresAt, now)
  if (state === "expired" || row.user.status !== "active") {
    cache.delete(sessionId)
    await db.delete(sessions).where(eq(sessions.id, sessionId))
    return { status: "none" }
  }

  let expiresAt = row.expiresAt
  let refreshed = false
  if (state === "refresh") {
    expiresAt = sessionExpiry(now)
    refreshed = true
    await db
      .update(sessions)
      .set({ expiresAt, refreshedAt: now })
      .where(eq(sessions.id, sessionId))
  }

  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!)
  cache.set(sessionId, { user: row.user, expiresAt, cachedAt: now })
  return { status: "valid", user: row.user, sessionId, expiresAt, refreshed }
}

export async function endSession(db: Db, sessionId: string): Promise<void> {
  cache.delete(sessionId)
  await db.delete(sessions).where(eq(sessions.id, sessionId))
}

/** Log out everywhere (e.g. after removing a passkey or deleting an account). */
export async function endAllSessions(db: Db, userId: number): Promise<void> {
  for (const [id, entry] of cache)
    if (entry.user.id === userId) cache.delete(id)
  await db.delete(sessions).where(eq(sessions.userId, userId))
}

/** "Log out all other devices." */
export async function endOtherSessions(
  db: Db,
  userId: number,
  keepSessionId: string,
): Promise<void> {
  for (const [id, entry] of cache) {
    if (entry.user.id === userId && id !== keepSessionId) cache.delete(id)
  }
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), ne(sessions.id, keepSessionId)))
}
