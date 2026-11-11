/**
 * The home feed: one page of activities, then everything they point at in a
 * handful of queries (users, posts, photos).
 */
import { and, asc, desc, eq, gte, inArray, lt } from "drizzle-orm"
import { type Mood, parseMood } from "#lib/domain/moods.ts"
import { FEED_PAGE, type FeedTab, feedClassFor } from "#lib/domain/feed.ts"
import { can, type Viewer } from "#lib/domain/permissions.ts"
import type { Db } from "../db/client.ts"
import { activities, posts, subjects, users } from "../db/schema.ts"
import { type CommentItem, interactionsFor } from "./comments.ts"
import { type PollView, pollsFor } from "./polls.ts"
import { type PostPhoto, photosOfPosts } from "./posts.ts"
import type { ReactionId } from "#lib/domain/reactions.ts"

export type FeedUser = {
  id: number
  username: string
  displayName: string
  status: "placeholder" | "active" | "deleted"
  avatarKey: string | null
  isBirthdayPerson: boolean
}

export type FeedPost = {
  id: number
  body: string
  createdAt: number
  editedAt: number | null
  author: FeedUser
  wallOwner: FeedUser | null
  photos: PostPhoto[]
  /** For polls: options, results and the viewer's vote. */
  poll: PollView | null
  reactionCounts: Partial<Record<string, number>>
  commentCount: number
  canEdit: boolean
  canDelete: boolean
  mine: ReactionId[]
  comments: CommentItem[]
}

export type FeedItem =
  | { id: number; kind: "post"; createdAt: number; post: FeedPost }
  | {
      id: number
      kind: "wall_post"
      createdAt: number
      actor: FeedUser
      target: FeedUser
      post: FeedPost
    }
  | {
      id: number
      kind: "joined"
      createdAt: number
      actor: FeedUser
      /** The birthday person arriving (the reveal). */
      birthdayPerson: boolean
    }
  | {
      id: number
      kind: "friends"
      createdAt: number
      actor: FeedUser
      target: FeedUser
    }
  | {
      id: number
      kind: "status"
      createdAt: number
      actor: FeedUser
      /** Empty for a mood on its own. */
      text: string
      mood: Mood | null
    }
  | {
      id: number
      kind: "poll_ended"
      createdAt: number
      actor: FeedUser
      post: FeedPost
    }
  | {
      id: number
      kind: "birthday"
      createdAt: number
      actor: FeedUser
    }
  | {
      id: number
      kind: "level_up"
      createdAt: number
      actor: FeedUser
      /** The level number reached; its title comes from the config when shown. */
      level: number
    }
  | {
      id: number
      kind: "bf_new" | "bf_regained"
      createdAt: number
      actor: FeedUser
      target: FeedUser
    }
  | {
      id: number
      kind: "bf_ended"
      createdAt: number
      /** Who moved on. */
      actor: FeedUser
      /** The ex. */
      target: FeedUser
      /** The new best friend, or null for a solo breakup. */
      next: FeedUser | null
      regained: boolean
    }

const userColumns = {
  id: users.id,
  username: users.username,
  displayName: users.displayName,
  status: users.status,
  avatarKey: users.avatarKey,
  isBirthdayPerson: users.isBirthdayPerson,
}

export async function feedPage(
  db: Db,
  input: {
    viewer: Viewer
    tab: FeedTab
    before?: number
    /** How many pages' worth of the newest items (see FEED_MAX_PAGES). */
    pages?: number
  },
): Promise<{
  items: FeedItem[]
  next: number | null
  /** On a `before` page: the cursor of the page above it, or null for the top. */
  newer: number | null
}> {
  const feedClass = feedClassFor(input.tab)
  const size = FEED_PAGE * (input.before ? 1 : (input.pages ?? 1))
  const [rows, above] = await Promise.all([
    db
      .select()
      .from(activities)
      .where(
        and(
          feedClass ? eq(activities.feedClass, feedClass) : undefined,
          input.before ? lt(activities.id, input.before) : undefined,
        ),
      )
      .orderBy(desc(activities.id))
      .limit(size + 1),
    // The page above a `before` page: the next FEED_PAGE items up.
    input.before
      ? db
          .select({ id: activities.id })
          .from(activities)
          .where(
            and(
              feedClass ? eq(activities.feedClass, feedClass) : undefined,
              gte(activities.id, input.before),
            ),
          )
          .orderBy(asc(activities.id))
          .limit(FEED_PAGE + 1)
      : [],
  ])
  const page = rows.slice(0, size)
  const next = rows.length > size ? page.at(-1)!.id : null
  const newer = above.length > FEED_PAGE ? above[FEED_PAGE - 1].id + 1 : null

  const userIds = new Set<number>()
  const postIds = new Set<number>()
  for (const row of page) {
    if (row.actorId) userIds.add(row.actorId)
    if (row.targetUserId) userIds.add(row.targetUserId)
    const next = (row.data as { newBestFriendId?: unknown } | null)
      ?.newBestFriendId
    if (row.kind === "bf_ended" && typeof next === "number") userIds.add(next)
    if (
      (row.kind === "post" ||
        row.kind === "wall_post" ||
        row.kind === "poll_ended") &&
      row.subjectId
    )
      postIds.add(row.subjectId)
  }

  const [postRows, photosByPost] = await Promise.all([
    postIds.size
      ? db
          .select({
            id: posts.id,
            kind: posts.kind,
            pollEndsAt: posts.pollEndsAt,
            body: posts.body,
            createdAt: posts.createdAt,
            editedAt: posts.editedAt,
            authorId: posts.authorId,
            wallOwnerId: posts.wallOwnerId,
            reactionCounts: subjects.reactionCounts,
            commentCount: subjects.commentCount,
          })
          .from(posts)
          .innerJoin(subjects, eq(subjects.id, posts.id))
          .where(inArray(posts.id, [...postIds]))
      : [],
    photosOfPosts(db, [...postIds]),
  ])
  for (const post of postRows) {
    userIds.add(post.authorId)
    if (post.wallOwnerId) userIds.add(post.wallOwnerId)
  }
  const [userRows, extras, polls] = await Promise.all([
    userIds.size
      ? db
          .select(userColumns)
          .from(users)
          .where(inArray(users.id, [...userIds]))
      : [],
    interactionsFor(
      db,
      input.viewer,
      postRows.map((post) => ({ id: post.id, ownerId: post.authorId })),
      { latest: 2 },
    ),
    pollsFor(
      db,
      input.viewer.id,
      postRows
        .filter((post) => post.kind === "poll")
        .map((post) => ({ id: post.id, endsAt: post.pollEndsAt })),
      Date.now(),
    ),
  ])
  const usersById = new Map(userRows.map((user) => [user.id, user]))
  const postById = new Map<number, FeedPost>()
  for (const row of postRows) {
    const author = usersById.get(row.authorId)
    if (!author) continue
    const resource = {
      kind: "post",
      authorId: row.authorId,
      wallOwnerId: row.wallOwnerId,
    } as const
    postById.set(row.id, {
      id: row.id,
      body: row.body,
      createdAt: row.createdAt,
      editedAt: row.editedAt,
      author,
      wallOwner: row.wallOwnerId
        ? (usersById.get(row.wallOwnerId) ?? null)
        : null,
      photos: photosByPost.get(row.id) ?? [],
      poll: polls.get(row.id) ?? null,
      reactionCounts: row.reactionCounts ?? {},
      commentCount: row.commentCount,
      canEdit: can(input.viewer, "edit", resource),
      canDelete: can(input.viewer, "delete", resource),
      mine: extras.get(row.id)?.mine ?? [],
      comments: extras.get(row.id)?.comments ?? [],
    })
  }

  const items: FeedItem[] = []
  for (const row of page) {
    const actor = row.actorId ? usersById.get(row.actorId) : undefined
    const base = { id: row.id, createdAt: row.createdAt }
    if (row.kind === "post") {
      const post = row.subjectId ? postById.get(row.subjectId) : undefined
      if (post) items.push({ ...base, kind: "post", post })
    } else if (row.kind === "wall_post") {
      const post = row.subjectId ? postById.get(row.subjectId) : undefined
      const target = row.targetUserId
        ? usersById.get(row.targetUserId)
        : undefined
      if (post && actor && target)
        items.push({ ...base, kind: "wall_post", actor, target, post })
    } else if (row.kind === "joined" && actor) {
      items.push({
        ...base,
        kind: "joined",
        actor,
        birthdayPerson: Boolean(
          (row.data as { birthdayPerson?: unknown } | null)?.birthdayPerson,
        ),
      })
    } else if (row.kind === "friends" && actor) {
      const target = row.targetUserId
        ? usersById.get(row.targetUserId)
        : undefined
      if (target) items.push({ ...base, kind: "friends", actor, target })
    } else if ((row.kind === "bf_new" || row.kind === "bf_regained") && actor) {
      const target = row.targetUserId
        ? usersById.get(row.targetUserId)
        : undefined
      if (target) items.push({ ...base, kind: row.kind, actor, target })
    } else if (row.kind === "bf_ended" && actor) {
      const target = row.targetUserId
        ? usersById.get(row.targetUserId)
        : undefined
      const data = (row.data ?? {}) as {
        newBestFriendId?: number | null
        regained?: boolean
      }
      const next = data.newBestFriendId
        ? (usersById.get(data.newBestFriendId) ?? null)
        : null
      if (target)
        items.push({
          ...base,
          kind: "bf_ended",
          actor,
          target,
          next,
          regained: Boolean(data.regained),
        })
    } else if (row.kind === "status" && actor) {
      const data = row.data as { text?: unknown; mood?: unknown } | null
      const text = data?.text
      // Only the latest status is news; edits within the hour merged into this row.
      if (typeof text === "string")
        items.push({
          ...base,
          createdAt: row.updatedAt,
          kind: "status",
          actor,
          text,
          mood: parseMood(data?.mood),
        })
    } else if (row.kind === "poll_ended" && actor) {
      const post = row.subjectId ? postById.get(row.subjectId) : undefined
      if (post) items.push({ ...base, kind: "poll_ended", actor, post })
    } else if (row.kind === "level_up" && actor) {
      const level = (row.data as { level?: unknown } | null)?.level
      if (typeof level === "number")
        items.push({ ...base, kind: "level_up", actor, level })
    } else if (row.kind === "birthday" && actor) {
      items.push({ ...base, kind: "birthday", actor })
    }
  }
  return { items, next, newer }
}
