/**
 * The birthday person (BP): created ahead of time as a placeholder so friends
 * can fill their wall during seeding; they claim the account on reveal day.
 */
import { count, eq, ne, and } from "drizzle-orm"
import { randomToken } from "#lib/domain/tokens.ts"
import { newId } from "#lib/domain/ids.ts"
import type { Db } from "../db/client.ts"
import { isUniqueViolation } from "../db/guard.ts"
import { userStats, users } from "../db/schema.ts"

export async function birthdayPerson(db: Db) {
  const [row] = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      status: users.status,
      claimedAt: users.claimedAt,
      avatarKey: users.avatarKey,
    })
    .from(users)
    .where(eq(users.isBirthdayPerson, true))
  return row ?? null
}

type Progress = Awaited<ReturnType<typeof readSeedingProgress>>
let cached: { at: number; value: Progress } | undefined

/** Creates the placeholder, or renames it while it's still unclaimed. */
export async function saveBirthdayPerson(
  db: Db,
  input: { displayName: string; username: string; now: number },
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
      })
      return "created"
    }
    if (existing.status !== "placeholder") return "claimed"
    await db
      .update(users)
      .set({ username: input.username, displayName: input.displayName })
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
  const bp = await birthdayPerson(db)
  if (!bp || bp.status !== "placeholder") return null
  const [[stats], [people]] = await Promise.all([
    db
      .select({ wallPosts: userStats.wallPostsReceived })
      .from(userStats)
      .where(eq(userStats.userId, bp.id)),
    db
      .select({ n: count() })
      .from(users)
      .where(and(eq(users.status, "active"), ne(users.id, bp.id))),
  ])
  return {
    bp: { username: bp.username, displayName: bp.displayName },
    wallPosts: stats?.wallPosts ?? 0,
    members: people?.n ?? 0,
  }
}
