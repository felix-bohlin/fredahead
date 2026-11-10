/**
 * Polls (rules in domain/polls.ts). A poll is a timeline post of kind
 * "poll": its question is the post body, so reactions, comments, mentions
 * and the feed work as for any post.
 */
import { and, asc, eq, inArray, sql } from "drizzle-orm"
import { newId } from "#lib/domain/ids.ts"
import { isActive, type Viewer } from "#lib/domain/permissions.ts"
import {
  checkPoll,
  isOpen,
  type OptionResult,
  type PollDuration,
  type PollProblem,
  results,
} from "#lib/domain/polls.ts"
import type { Db } from "../db/client.ts"
import { assertInBatch, isGuardFailure } from "../db/guard.ts"
import {
  activities,
  notifications,
  pollOptions,
  pollVotes,
  posts,
  subjects,
} from "../db/schema.ts"
import { mentionNotifications, mentionRecipients } from "./mentions.ts"

export async function createPoll(
  db: Db,
  input: {
    author: Viewer
    question: string
    options: string[]
    duration: PollDuration
    photoCount: number
    now: number
  },
): Promise<
  | { ok: true; postId: number }
  | { ok: false; problem: PollProblem | "not_allowed" }
> {
  const { author, now } = input
  if (!isActive(author)) return { ok: false, problem: "not_allowed" }
  const checked = checkPoll(input)
  if (!checked.ok) return checked
  const mentioned = await mentionRecipients(db, checked.question, author.id)
  const postId = newId(now)
  await db.batch([
    db
      .insert(subjects)
      .values({ id: postId, kind: "post", ownerId: author.id, createdAt: now }),
    db.insert(posts).values({
      id: postId,
      authorId: author.id,
      body: checked.question,
      kind: "poll",
      pollEndsAt: checked.endsAt,
      createdAt: now,
    }),
    db.insert(pollOptions).values(
      checked.options.map((label, position) => ({
        id: newId(now),
        postId,
        position,
        label,
      })),
    ),
    db.insert(activities).values({
      id: newId(now),
      kind: "post",
      feedClass: "post",
      actorId: author.id,
      subjectId: postId,
      createdAt: now,
      updatedAt: now,
    }),
    ...mentionNotifications(db, mentioned, {
      actorId: author.id,
      subjectId: postId,
      now,
    }),
  ])
  return { ok: true, postId }
}

/** One vote per person, final, only while the poll is open. */
export async function vote(
  db: Db,
  input: { viewer: Viewer; postId: number; optionId: number; now: number },
): Promise<"voted" | "already" | "closed" | "not_found" | "not_allowed"> {
  const { viewer, postId, optionId, now } = input
  if (!isActive(viewer)) return "not_allowed"
  const [poll] = await db
    .select({ endsAt: posts.pollEndsAt })
    .from(posts)
    .innerJoin(pollOptions, eq(pollOptions.postId, posts.id))
    .where(
      and(
        eq(posts.id, postId),
        eq(posts.kind, "poll"),
        eq(pollOptions.id, optionId),
      ),
    )
  if (!poll) return "not_found"
  if (!isOpen(poll.endsAt, now)) return "closed"
  try {
    const [inserted] = await db
      .insert(pollVotes)
      .values({ postId, userId: viewer.id, optionId, createdAt: now })
      .onConflictDoNothing()
      .returning({ postId: pollVotes.postId })
    return inserted ? "voted" : "already"
  } catch (error) {
    // The poll was deleted in between.
    if (isGuardFailure(error) || String(error).includes("FOREIGN KEY"))
      return "not_found"
    throw error
  }
}

export type PollView = {
  endsAt: number | null
  open: boolean
  /** The option the viewer voted for. */
  mine: number | null
  /** Results show once you've voted or the poll is over. */
  showResults: boolean
  total: number
  options: OptionResult[]
}

/** Options, counts and the viewer's vote for some poll posts. */
export async function pollsFor(
  db: Db,
  viewerId: number,
  polls: { id: number; endsAt: number | null }[],
  now: number,
): Promise<Map<number, PollView>> {
  const byPost = new Map<number, PollView>()
  if (!polls.length) return byPost
  const ids = polls.map((poll) => poll.id)
  const [optionRows, countRows, mineRows] = await Promise.all([
    db
      .select({
        id: pollOptions.id,
        postId: pollOptions.postId,
        label: pollOptions.label,
      })
      .from(pollOptions)
      .where(inArray(pollOptions.postId, ids))
      .orderBy(asc(pollOptions.position)),
    db
      .select({ optionId: pollVotes.optionId, n: sql<number>`count(*)` })
      .from(pollVotes)
      .where(inArray(pollVotes.postId, ids))
      .groupBy(pollVotes.optionId),
    db
      .select({ postId: pollVotes.postId, optionId: pollVotes.optionId })
      .from(pollVotes)
      .where(
        and(inArray(pollVotes.postId, ids), eq(pollVotes.userId, viewerId)),
      ),
  ])
  const counts = new Map(countRows.map((row) => [row.optionId, row.n]))
  const mine = new Map(mineRows.map((row) => [row.postId, row.optionId]))
  for (const poll of polls) {
    const options = optionRows.filter((option) => option.postId === poll.id)
    const open = isOpen(poll.endsAt, now)
    const shown = results(options, counts)
    const myVote = mine.get(poll.id) ?? null
    byPost.set(poll.id, {
      endsAt: poll.endsAt,
      open,
      mine: myVote,
      showResults: myVote !== null || !open,
      total: shown.total,
      options: shown.options,
    })
  }
  return byPost
}

/**
 * Polls that ended since the last run get a "poll ended" feed event and a
 * notification for their author (nightly cron). Each only once.
 */
export async function announcePollEnds(db: Db, now: number) {
  const ended = await db.all<{ id: number; authorId: number }>(sql`
    SELECT p.id AS id, p.author_id AS authorId FROM posts p
    WHERE p.kind = 'poll' AND p.poll_ends_at IS NOT NULL AND p.poll_ends_at <= ${now}
      AND NOT EXISTS (SELECT 1 FROM activities a WHERE a.coalesce_key = 'poll_ended:' || p.id)`)
  for (const poll of ended) {
    try {
      await db.batch([
        assertInBatch(
          db,
          sql`EXISTS (SELECT 1 FROM posts WHERE id = ${poll.id})`,
        ),
        db
          .insert(activities)
          .values({
            id: newId(now),
            kind: "poll_ended",
            feedClass: "event",
            actorId: poll.authorId,
            subjectId: poll.id,
            coalesceKey: `poll_ended:${poll.id}`,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing(),
        db
          .insert(notifications)
          .values({
            id: newId(now),
            recipientId: poll.authorId,
            kind: "poll_ended",
            groupKey: `poll_ended:${poll.id}`,
            subjectId: poll.id,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing(),
      ])
    } catch (error) {
      if (!isGuardFailure(error)) throw error
    }
  }
  return ended.length
}
