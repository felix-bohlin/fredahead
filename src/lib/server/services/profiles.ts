/**
 * Members, profiles and walls. Wall posts are posts with a wall_owner_id:
 * they stay on the profile and show up in the home feed only as a compact
 * "Anna wrote on Erik's wall" event (the user's choice).
 */
import { and, desc, eq, lt, ne, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import { POINTS_CONFIG } from "#lib/config/points.ts"
import { newId } from "#lib/domain/ids.ts"
import { levelFor, pointsSql } from "#lib/domain/points.ts"
import type { ProfileTheme } from "#lib/domain/profile-theme.ts"
import type { SiteStyle } from "#lib/domain/site-style.ts"
import { can, canPostOnWall, type Viewer } from "#lib/domain/permissions.ts"
import { cleanBody } from "#lib/domain/text.ts"
import { forgetCachedUser } from "../auth/session.ts"
import type { Db } from "../db/client.ts"
import { assertInBatch, isGuardFailure } from "../db/guard.ts"
import { relation } from "./friends.ts"
import { mentionNotifications, mentionRecipients } from "./mentions.ts"
import {
  activities,
  notifications,
  posts,
  subjects,
  userStats,
  users,
} from "../db/schema.ts"
import { wantPush } from "../push/queue.ts"

export const WALL_POST_MAX = 2000
export const PRESENTATION_MAX = 1000
const WALL_PAGE = 20

const inviter = alias(users, "inviter")
const bestFriend = alias(users, "best_friend")

export async function profileByUsername(db: Db, username: string) {
  const [row] = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      role: users.role,
      status: users.status,
      isBirthdayPerson: users.isBirthdayPerson,
      presentation: users.presentation,
      statusText: users.statusText,
      statusMood: users.statusMood,
      statusAt: users.statusAt,
      avatarKey: users.avatarKey,
      birthdayDay: users.birthdayDay,
      birthdayMonth: users.birthdayMonth,
      profileTheme: users.profileTheme,
      createdAt: users.createdAt,
      invitedByUsername: inviter.username,
      invitedByName: inviter.displayName,
      bestFriendUsername: bestFriend.username,
      bestFriendName: bestFriend.displayName,
      friends: userStats.friends,
      wallPostsReceived: userStats.wallPostsReceived,
    })
    .from(users)
    .leftJoin(inviter, eq(inviter.id, users.invitedBy))
    .leftJoin(bestFriend, eq(bestFriend.id, users.bestFriendId))
    .leftJoin(userStats, eq(userStats.userId, users.id))
    .where(and(eq(users.username, username), ne(users.status, "deleted")))
  return row ?? null
}

/** What the hover card over a name or avatar shows, as the viewer sees it. */
export async function profileCard(db: Db, viewerId: number, username: string) {
  const [row] = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      status: users.status,
      isBirthdayPerson: users.isBirthdayPerson,
      avatarKey: users.avatarKey,
      statusText: users.statusText,
      statusMood: users.statusMood,
      bestFriendUsername: bestFriend.username,
      bestFriendName: bestFriend.displayName,
      friends: userStats.friends,
      points: sql<number>`coalesce(${sql.raw(pointsSql(POINTS_CONFIG))}, 0)`,
    })
    .from(users)
    .leftJoin(bestFriend, eq(bestFriend.id, users.bestFriendId))
    .leftJoin(userStats, eq(userStats.userId, users.id))
    .where(and(eq(users.username, username), ne(users.status, "deleted")))
  if (!row) return null
  const { id, points, ...card } = row
  const level = levelFor(points, POINTS_CONFIG)
  return {
    ...card,
    friends: card.friends ?? 0,
    points,
    level: { number: level.number, sv: level.level.sv, en: level.level.en },
    relation: await relation(db, viewerId, id),
  }
}

export type ProfileCard = NonNullable<Awaited<ReturnType<typeof profileCard>>>

export async function wallPosts(db: Db, wallOwnerId: number, before?: number) {
  const author = alias(users, "author")
  const rows = await db
    .select({
      id: posts.id,
      body: posts.body,
      createdAt: posts.createdAt,
      editedAt: posts.editedAt,
      authorId: posts.authorId,
      authorUsername: author.username,
      authorName: author.displayName,
      authorStatus: author.status,
      authorAvatar: author.avatarKey,
      reactionCounts: subjects.reactionCounts,
      commentCount: subjects.commentCount,
    })
    .from(posts)
    .innerJoin(subjects, eq(subjects.id, posts.id))
    .innerJoin(author, eq(author.id, posts.authorId))
    .where(
      and(
        eq(posts.wallOwnerId, wallOwnerId),
        before ? lt(posts.id, before) : undefined,
      ),
    )
    .orderBy(desc(posts.id))
    .limit(WALL_PAGE + 1)
  return { posts: rows.slice(0, WALL_PAGE), more: rows.length > WALL_PAGE }
}

export type WallProblem = "empty" | "too_long" | "not_allowed" | "gone"

export async function writeOnWall(
  db: Db,
  input: { author: Viewer; wallOwnerId: number; body: string; now: number },
): Promise<{ ok: true; postId: number } | { ok: false; problem: WallProblem }> {
  const { now, author } = input
  const body = cleanBody(input.body, WALL_POST_MAX)
  if (!body)
    return { ok: false, problem: input.body.trim() ? "too_long" : "empty" }

  const [owner] = await db
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, input.wallOwnerId))
  if (!owner || !canPostOnWall(author, owner))
    return { ok: false, problem: "not_allowed" }
  // The wall owner hears about it as a wall post already.
  const mentioned = await mentionRecipients(db, body, author.id, [
    input.wallOwnerId,
  ])

  const postId = newId(now)
  const statements = [
    assertInBatch(
      db,
      sql`(SELECT status FROM users WHERE id = ${input.wallOwnerId}) <> 'deleted'`,
    ),
    // The author owns the post: reactions and comments on it credit them.
    db
      .insert(subjects)
      .values({ id: postId, kind: "post", ownerId: author.id, createdAt: now }),
    db.insert(posts).values({
      id: postId,
      authorId: author.id,
      wallOwnerId: input.wallOwnerId,
      body,
      createdAt: now,
    }),
    db.insert(activities).values({
      id: newId(now),
      kind: "wall_post",
      feedClass: "event",
      actorId: author.id,
      targetUserId: input.wallOwnerId,
      subjectId: postId,
      createdAt: now,
      updatedAt: now,
    }),
    ...mentionNotifications(db, mentioned, {
      actorId: author.id,
      subjectId: postId,
      now,
    }),
  ] as const
  try {
    if (input.wallOwnerId !== author.id) {
      await db.batch([
        ...statements,
        db.insert(notifications).values({
          id: newId(now),
          recipientId: input.wallOwnerId,
          kind: "wall_post",
          groupKey: `wall_post:${postId}`,
          actorId: author.id,
          subjectId: postId,
          createdAt: now,
          updatedAt: now,
        }),
      ])
      wantPush([input.wallOwnerId])
    } else {
      await db.batch([...statements])
    }
  } catch (error) {
    if (isGuardFailure(error)) return { ok: false, problem: "gone" }
    throw error
  }
  return { ok: true, postId }
}

/** Deletes a post (and, by cascade, its comments, reactions, events and notifications). */
export async function deletePost(
  db: Db,
  viewer: Viewer,
  postId: number,
): Promise<"deleted" | "not_allowed" | "not_found"> {
  const [post] = await db
    .select({ authorId: posts.authorId, wallOwnerId: posts.wallOwnerId })
    .from(posts)
    .where(eq(posts.id, postId))
  if (!post) return "not_found"
  if (!can(viewer, "delete", { kind: "post", ...post })) return "not_allowed"
  await db.delete(subjects).where(eq(subjects.id, postId))
  return "deleted"
}

/** Everyone who isn't deleted, birthday person (placeholder or not) included. */
export function members(db: Db) {
  return db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      status: users.status,
      isBirthdayPerson: users.isBirthdayPerson,
      avatarKey: users.avatarKey,
      statusText: users.statusText,
      statusMood: users.statusMood,
      birthdayDay: users.birthdayDay,
      birthdayMonth: users.birthdayMonth,
      friends: userStats.friends,
      points: sql<number>`coalesce(${sql.raw(pointsSql(POINTS_CONFIG))}, 0)`,
    })
    .from(users)
    .leftJoin(userStats, eq(userStats.userId, users.id))
    .where(ne(users.status, "deleted"))
    .orderBy(users.displayName)
}

/**
 * "I rampljuset": a handful of random members for the start page's photo
 * strip, the ones with a picture first. A new handful each visit.
 */
export function spotlight(db: Db, size = 8) {
  return db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      avatarKey: users.avatarKey,
      isBirthdayPerson: users.isBirthdayPerson,
      statusMood: users.statusMood,
    })
    .from(users)
    .where(eq(users.status, "active"))
    .orderBy(sql`${users.avatarKey} IS NULL`, sql`random()`)
    .limit(size)
}

/** Saves (or with null, clears) a member's profile theme. */
export async function setProfileTheme(
  db: Db,
  userId: number,
  theme: ProfileTheme | null,
) {
  await db
    .update(users)
    .set({ profileTheme: theme })
    .where(eq(users.id, userId))
}

/** The member's site style (Klistermärke or Portalen, domain/site-style.ts). */
export async function setSiteStyle(db: Db, userId: number, style: SiteStyle) {
  await db.update(users).set({ siteStyle: style }).where(eq(users.id, userId))
  // The session cache holds the style for <html>: show the new one now.
  forgetCachedUser(userId)
}

export async function updateProfile(
  db: Db,
  userId: number,
  input: {
    displayName: string
    presentation: string
    birthdayDay: number | null
    birthdayMonth: number | null
  },
) {
  await db
    .update(users)
    .set({
      displayName: input.displayName,
      presentation: input.presentation || null,
      birthdayDay: input.birthdayDay,
      birthdayMonth: input.birthdayMonth,
    })
    .where(eq(users.id, userId))
}
