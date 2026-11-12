/**
 * The birthday person (BP): created ahead of time as a placeholder so friends
 * can fill their wall during seeding; they claim the account on reveal day.
 */
import { and, count, eq, inArray, ne, notInArray, sql } from "drizzle-orm"
import { newId } from "#lib/domain/ids.ts"
import { randomToken, sha256Hex } from "#lib/domain/tokens.ts"
import { newSession } from "../auth/session.ts"
import type { Db } from "../db/client.ts"
import {
  assertInBatch,
  isGuardFailure,
  isUniqueViolation,
} from "../db/guard.ts"
import {
  activities,
  appSettings,
  credentials,
  notifications,
  userStats,
  users,
} from "../db/schema.ts"
import type { VerifiedCredential } from "./auth.ts"

export async function birthdayPerson(db: Db) {
  const [row] = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      status: users.status,
      claimedAt: users.claimedAt,
      avatarKey: users.avatarKey,
      birthdayDay: users.birthdayDay,
      birthdayMonth: users.birthdayMonth,
    })
    .from(users)
    .where(eq(users.isBirthdayPerson, true))
  return row ?? null
}

// ─── The reveal date (launch day) ───────────────────────────────────────────

const REVEAL_KEY = "reveal_date"
let revealCached: { at: number; value: string | null } | undefined

/**
 * The day the birthday person gets the card ("YYYY-MM-DD", Stockholm), or
 * null until an admin sets it. Read on every page, so cached for 30 s.
 */
export async function revealDate(
  db: Db,
  now = Date.now(),
  cacheMs = 30_000,
): Promise<string | null> {
  if (revealCached && now - revealCached.at < cacheMs) return revealCached.value
  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, REVEAL_KEY))
  // Stored as JSON, like every setting; anything but a date string is "unset".
  const value = typeof row?.value === "string" ? row.value : null
  revealCached = { at: now, value }
  return value
}

/** Sets (or, with null, clears) the reveal date. */
export async function saveRevealDate(db: Db, date: string | null) {
  revealCached = undefined
  cached = undefined
  if (!date) {
    await db.delete(appSettings).where(eq(appSettings.key, REVEAL_KEY))
    return
  }
  await db
    .insert(appSettings)
    .values({ key: REVEAL_KEY, value: date })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: date } })
}

type Progress = Awaited<ReturnType<typeof readSeedingProgress>>
let cached: { at: number; value: Progress } | undefined

/** Creates the placeholder, or renames it while it's still unclaimed. */
export async function saveBirthdayPerson(
  db: Db,
  input: {
    displayName: string
    username: string
    /** Their own birthday (for the crown, and the splash's wording). */
    birthday?: { birthdayDay: number | null; birthdayMonth: number | null }
    now: number
  },
): Promise<"created" | "updated" | "claimed" | "username_taken"> {
  // The banner reads this; don't let this isolate show stale state after a save.
  cached = undefined
  const existing = await birthdayPerson(db)
  try {
    if (!existing) {
      await db.insert(users).values({
        id: newId(input.now),
        username: input.username,
        displayName: input.displayName,
        status: "placeholder",
        isBirthdayPerson: true,
        webauthnHandle: randomToken(16),
        createdAt: input.now,
        ...input.birthday,
      })
      return "created"
    }
    if (existing.status !== "placeholder") return "claimed"
    await db
      .update(users)
      .set({
        username: input.username,
        displayName: input.displayName,
        ...input.birthday,
      })
      .where(eq(users.id, existing.id))
    return "updated"
  } catch (error) {
    if (isUniqueViolation(error, "users.username")) return "username_taken"
    throw error
  }
}

/**
 * The seeding banner: shown while the BP hasn't claimed their account yet.
 * Read on every page, so it's cached for 30 s per isolate.
 */
export async function seedingProgress(
  db: Db,
  now = Date.now(),
  cacheMs = 30_000,
): Promise<Progress> {
  if (cached && now - cached.at < cacheMs) return cached.value
  const value = await readSeedingProgress(db)
  cached = { at: now, value }
  return value
}

async function readSeedingProgress(db: Db) {
  // All at once (one round trip to D1, not two): the counts find the
  // birthday person themselves instead of waiting for bp.id.
  const bpId = db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.isBirthdayPerson, true))
  const [bp, [stats], [people], date] = await Promise.all([
    birthdayPerson(db),
    db
      .select({ wallPosts: userStats.wallPostsReceived })
      .from(userStats)
      .where(inArray(userStats.userId, bpId)),
    db
      .select({ n: count() })
      .from(users)
      .where(and(eq(users.status, "active"), notInArray(users.id, bpId))),
    revealDate(db),
  ])
  if (!bp || bp.status !== "placeholder") return null
  return {
    bp: { username: bp.username, displayName: bp.displayName },
    wallPosts: stats?.wallPosts ?? 0,
    members: people?.n ?? 0,
    /** Launch day, or null while it isn't set ("soon"). */
    revealDate: date,
  }
}

// ─── The claim (reveal day) ─────────────────────────────────────────────────

/**
 * A fresh claim link for the printed card. Making a new one cancels the
 * previous card. Only while the birthday person is still a placeholder.
 */
export async function createClaimLink(
  db: Db,
): Promise<
  { ok: true; token: string } | { ok: false; problem: "no_bp" | "claimed" }
> {
  const bp = await birthdayPerson(db)
  if (!bp) return { ok: false, problem: "no_bp" }
  if (bp.status !== "placeholder") return { ok: false, problem: "claimed" }
  const token = randomToken()
  await db
    .update(users)
    .set({ claimTokenHash: await sha256Hex(token) })
    .where(and(eq(users.id, bp.id), eq(users.status, "placeholder")))
  return { ok: true, token }
}

/** What the claim page shows. GET-safe: no writes (chat apps preview links). */
export async function claimInfo(db: Db, token: string) {
  const [row] = await db
    .select({
      displayName: users.displayName,
      username: users.username,
      handle: users.webauthnHandle,
      status: users.status,
    })
    .from(users)
    .where(
      and(
        eq(users.claimTokenHash, await sha256Hex(token)),
        eq(users.isBirthdayPerson, true),
      ),
    )
  if (!row || row.status !== "placeholder") return null
  return row
}

/**
 * The birthday person takes over their account: it turns active, becomes a
 * co-admin, gets the passkey and a session, and everyone is told. One batch,
 * guarded on the claim token, so a card works exactly once.
 */
export async function claimAccount(
  db: Db,
  input: {
    claimHash: string
    credential: VerifiedCredential
    locale: "sv" | "en"
    uaLabel: string | null
    now: number
  },
): Promise<
  | { ok: true; userId: number; token: string; expiresAt: number }
  | { ok: false; problem: "used" }
> {
  const { now } = input
  const [bp] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.claimTokenHash, input.claimHash),
        eq(users.status, "placeholder"),
        eq(users.isBirthdayPerson, true),
      ),
    )
  if (!bp) return { ok: false, problem: "used" }
  const everyone = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.status, "active"), ne(users.id, bp.id)))
  const session = await newSession(db, {
    userId: bp.id,
    via: "claim",
    uaLabel: input.uaLabel,
    now,
  })
  cached = undefined
  try {
    await db.batch([
      assertInBatch(
        db,
        sql`EXISTS (SELECT 1 FROM users WHERE id = ${bp.id} AND status = 'placeholder' AND claim_token_hash = ${input.claimHash})`,
      ),
      db
        .update(users)
        .set({
          status: "active",
          role: "admin",
          claimedAt: now,
          claimTokenHash: null,
          locale: input.locale,
        })
        .where(eq(users.id, bp.id)),
      db.insert(credentials).values({
        ...input.credential,
        userId: bp.id,
        createdAt: now,
        lastUsedAt: now,
      }),
      session.insert,
      db.insert(activities).values({
        id: newId(now),
        kind: "joined",
        feedClass: "event",
        actorId: bp.id,
        data: { birthdayPerson: true },
        createdAt: now,
        updatedAt: now,
      }),
      ...everyone.map((member) =>
        db.insert(notifications).values({
          id: newId(now),
          recipientId: member.id,
          kind: "bp_arrived",
          groupKey: `bp_arrived:${bp.id}`,
          actorId: bp.id,
          createdAt: now,
          updatedAt: now,
        }),
      ),
    ])
  } catch (error) {
    if (isGuardFailure(error)) return { ok: false, problem: "used" }
    throw error
  }
  return {
    ok: true,
    userId: bp.id,
    token: session.token,
    expiresAt: session.expiresAt,
  }
}

/** For the splash: what the friends made while the birthday person was away. */
export async function revealStats(db: Db, bpId: number) {
  const row = await db.get<{
    wallPosts: number
    writers: number
    photos: number
    members: number
  }>(sql`SELECT
      (SELECT count(*) FROM posts WHERE wall_owner_id = ${bpId}) AS wallPosts,
      (SELECT count(DISTINCT author_id) FROM posts WHERE wall_owner_id = ${bpId}) AS writers,
      (SELECT count(*) FROM photos WHERE state = 'ready') AS photos,
      (SELECT count(*) FROM users WHERE status = 'active' AND id <> ${bpId}) AS members`)
  return {
    wallPosts: row?.wallPosts ?? 0,
    writers: row?.writers ?? 0,
    photos: row?.photos ?? 0,
    members: row?.members ?? 0,
  }
}
