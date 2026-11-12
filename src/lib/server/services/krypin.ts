/**
 * The facts behind a new member's "Fixa ditt krypin!" card (domain/krypin.ts),
 * and who invited them, for "Adda Anna, som bjöd in dig".
 */
import { eq, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import type { KrypinFacts } from "#lib/domain/krypin.ts"
import type { Db } from "../db/client.ts"
import { userStats, users } from "../db/schema.ts"
import { relation } from "./friends.ts"

export async function krypinFacts(db: Db, userId: number) {
  const inviter = alias(users, "inviter")
  const [row] = await db
    .select({
      createdAt: users.createdAt,
      avatarKey: users.avatarKey,
      presentation: users.presentation,
      friends: userStats.friends,
      wallPostsWritten: userStats.wallPostsWritten,
      hasPush: sql<number>`EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = ${users.id})`,
      inviterId: inviter.id,
      inviterUsername: inviter.username,
      inviterName: inviter.displayName,
      inviterStatus: inviter.status,
    })
    .from(users)
    .leftJoin(userStats, eq(userStats.userId, users.id))
    .leftJoin(inviter, eq(inviter.id, users.invitedBy))
    .where(eq(users.id, userId))
  if (!row) return null
  const facts: KrypinFacts = {
    createdAt: row.createdAt,
    hasAvatar: row.avatarKey !== null,
    hasPresentation: Boolean(row.presentation?.trim()),
    friends: row.friends ?? 0,
    wallPostsWritten: row.wallPostsWritten ?? 0,
    hasPush: Boolean(row.hasPush),
  }
  const inviterActive = row.inviterId !== null && row.inviterStatus === "active"
  const inviterRelation = inviterActive
    ? await relation(db, userId, row.inviterId!)
    : null
  return {
    facts,
    inviter: inviterActive
      ? {
          username: row.inviterUsername!,
          displayName: row.inviterName!,
          friends: inviterRelation === "friends",
        }
      : null,
  }
}
