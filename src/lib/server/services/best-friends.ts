/**
 * Best friends (rules in domain/best-friends.ts). Every change is one D1
 * batch: exes are let go before the new pair is set (the unique index on
 * users.best_friend_id would refuse it otherwise), history is kept so a
 * reunion is "regained", and the feed gets its meme cards.
 */
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import {
  type BfProblem,
  type Ending,
  type PairPlan,
  type PersonState,
  planBreakup,
  planPairing,
  wouldDrop,
} from "#lib/domain/best-friends.ts"
import { friendPair } from "#lib/domain/friends.ts"
import { newId } from "#lib/domain/ids.ts"
import { isActive, type Viewer } from "#lib/domain/permissions.ts"
import type { Db } from "../db/client.ts"
import { assertInBatch, isGuardFailure } from "../db/guard.ts"
import {
  activities,
  bfHistory,
  bfRequests,
  notifications,
  users,
} from "../db/schema.ts"
import { wantPush } from "../push/queue.ts"

type Person = PersonState & {
  status: string
  displayName: string
  username: string
}

async function load(db: Db, ids: number[]) {
  const rows = await db
    .select({
      id: users.id,
      bestFriendId: users.bestFriendId,
      status: users.status,
      displayName: users.displayName,
      username: users.username,
    })
    .from(users)
    .where(inArray(users.id, ids))
  return new Map<number, Person>(rows.map((row) => [row.id, row]))
}

async function facts(db: Db, a: number, b: number) {
  const pair = friendPair(a, b)
  const row = await db.get<{
    friends: number
    before: number
    aToB: number
    bToA: number
  }>(sql`SELECT
      EXISTS (SELECT 1 FROM friendships WHERE user_low = ${pair.userLow} AND user_high = ${pair.userHigh}) AS friends,
      EXISTS (SELECT 1 FROM bf_history WHERE user_low = ${pair.userLow} AND user_high = ${pair.userHigh}) AS before,
      EXISTS (SELECT 1 FROM bf_requests WHERE from_id = ${a} AND to_id = ${b}) AS aToB,
      EXISTS (SELECT 1 FROM bf_requests WHERE from_id = ${b} AND to_id = ${a}) AS bToA`)
  return {
    friends: Boolean(row?.friends),
    pairedBefore: Boolean(row?.before),
    aAskedB: Boolean(row?.aToB),
    bAskedA: Boolean(row?.bToA),
  }
}

/** Who the member is best friends with now (their name), if anyone. */
export async function bestFriendName(db: Db, userId: number) {
  // One round trip: the member's row joined to their best friend's.
  const bf = alias(users, "bf")
  const [row] = await db
    .select({ name: bf.displayName })
    .from(users)
    .innerJoin(bf, eq(bf.id, users.bestFriendId))
    .where(eq(users.id, userId))
  return row?.name ?? null
}

/** What the profile needs to show between the viewer and someone. */
export async function bfStatus(db: Db, viewerId: number, otherId: number) {
  if (viewerId === otherId) return null
  // One round trip: both people with their best friends' names, and the
  // facts between them, side by side.
  const bf = alias(users, "bf")
  const [rows, pairFacts] = await Promise.all([
    db
      .select({
        id: users.id,
        bestFriendId: users.bestFriendId,
        bestFriendName: bf.displayName,
      })
      .from(users)
      .leftJoin(bf, eq(bf.id, users.bestFriendId))
      .where(inArray(users.id, [viewerId, otherId])),
    facts(db, viewerId, otherId),
  ])
  const me = rows.find((row) => row.id === viewerId)
  const other = rows.find((row) => row.id === otherId)
  if (!me || !other) return null
  const { friends, aAskedB: sent, bAskedA: received } = pairFacts
  // Names of people other than these two (the viewer's ex, their current).
  const name = (id: number | null) => {
    if (id === null || id === viewerId || id === otherId) return null
    if (id === me.bestFriendId) return me.bestFriendName
    if (id === other.bestFriendId) return other.bestFriendName
    return null
  }
  const drop = wouldDrop(me, otherId)
  return {
    friends,
    together: me.bestFriendId === otherId,
    sent,
    received,
    /** Who the viewer would stop being best friends with. */
    wouldDrop: name(drop),
    /** The other person's current best friend (not the viewer). */
    theirs: other.bestFriendId === viewerId ? null : name(other.bestFriendId),
  }
}

function endingStatements(
  db: Db,
  plan: { endings: Ending[] },
  newBestFriendOf: Map<number, number | null>,
  now: number,
  regained: boolean,
) {
  return plan.endings.flatMap(({ dropper, ex }) => {
    const pair = friendPair(dropper, ex)
    return [
      db
        .update(users)
        .set({ bestFriendId: null, bestFriendSince: null })
        .where(inArray(users.id, [dropper, ex])),
      db
        .update(bfHistory)
        .set({ endedAt: now, endedBy: dropper })
        .where(
          and(
            eq(bfHistory.userLow, pair.userLow),
            eq(bfHistory.userHigh, pair.userHigh),
            isNull(bfHistory.endedAt),
          ),
        ),
      db.insert(notifications).values({
        id: newId(now),
        recipientId: ex,
        kind: "bf_dropped",
        groupKey: `bf_dropped:${dropper}:${now}`,
        actorId: dropper,
        createdAt: now,
        updatedAt: now,
      }),
      // The "Friendship ended with Mudasir" card.
      db.insert(activities).values({
        id: newId(now),
        kind: "bf_ended",
        feedClass: "event",
        actorId: dropper,
        targetUserId: ex,
        data: {
          newBestFriendId: newBestFriendOf.get(dropper) ?? null,
          regained,
        },
        createdAt: now,
        updatedAt: now,
      }),
    ]
  })
}

async function applyPairing(db: Db, plan: PairPlan, now: number) {
  const pair = friendPair(plan.a, plan.b)
  const newOf = new Map<number, number | null>([
    [plan.a, plan.b],
    [plan.b, plan.a],
  ])
  await db.batch([
    // Still friends, and the request (either way) still stands.
    assertInBatch(
      db,
      sql`EXISTS (SELECT 1 FROM friendships WHERE user_low = ${pair.userLow} AND user_high = ${pair.userHigh})
        AND EXISTS (SELECT 1 FROM bf_requests WHERE (from_id = ${plan.a} AND to_id = ${plan.b}) OR (from_id = ${plan.b} AND to_id = ${plan.a}))`,
    ),
    ...endingStatements(db, plan, newOf, now, plan.regained),
    db
      .update(users)
      .set({ bestFriendId: plan.b, bestFriendSince: now })
      .where(eq(users.id, plan.a)),
    db
      .update(users)
      .set({ bestFriendId: plan.a, bestFriendSince: now })
      .where(eq(users.id, plan.b)),
    db.insert(bfHistory).values({ id: newId(now), ...pair, startedAt: now }),
    db.delete(bfRequests).where(inArray(bfRequests.fromId, [plan.a, plan.b])),
    db
      .delete(notifications)
      .where(
        or(
          and(
            eq(notifications.recipientId, plan.b),
            eq(notifications.groupKey, `bf_request:${plan.a}`),
          ),
          and(
            eq(notifications.recipientId, plan.a),
            eq(notifications.groupKey, `bf_request:${plan.b}`),
          ),
        ),
      ),
    db.insert(notifications).values({
      id: newId(now),
      recipientId: plan.a,
      kind: "bf_accepted",
      groupKey: `bf_accepted:${plan.b}:${now}`,
      actorId: plan.b,
      createdAt: now,
      updatedAt: now,
    }),
    ...(plan.event === "endings"
      ? []
      : [
          db.insert(activities).values({
            id: newId(now),
            kind:
              plan.event === "regained"
                ? ("bf_regained" as const)
                : ("bf_new" as const),
            feedClass: "event" as const,
            actorId: plan.b,
            targetUserId: plan.a,
            createdAt: now,
            updatedAt: now,
          }),
        ]),
  ])
  // The one who asked hears it's mutual; anyone dropped hears that too.
  wantPush([plan.a, ...plan.endings.map(({ ex }) => ex)])
}

export type BfResult =
  | "requested"
  | "paired"
  | "done"
  | BfProblem
  | "not_allowed"
  | "not_found"
  | "gone"

/** Ask someone to be your best friend (or accept, if they already asked you). */
export async function bfRequest(
  db: Db,
  input: { viewer: Viewer; otherId: number; now: number },
): Promise<BfResult> {
  const { viewer, otherId, now } = input
  if (!isActive(viewer)) return "not_allowed"
  const people = await load(db, [viewer.id, otherId])
  const me = people.get(viewer.id)
  const other = people.get(otherId)
  if (!me || !other || other.status !== "active") return "not_found"
  const known = await facts(db, viewer.id, otherId)
  if (known.bAskedA) return bfAccept(db, { viewer, fromId: otherId, now })
  const plan = planPairing({
    a: me,
    b: other,
    friends: known.friends,
    pairedBefore: known.pairedBefore,
  })
  if (!plan.ok) return plan.problem
  await db.batch([
    // One outgoing request at a time: asking someone else replaces it.
    db
      .insert(bfRequests)
      .values({ fromId: viewer.id, toId: otherId, createdAt: now })
      .onConflictDoUpdate({
        target: bfRequests.fromId,
        set: { toId: otherId, createdAt: now },
      }),
    db
      .insert(notifications)
      .values({
        id: newId(now),
        recipientId: otherId,
        kind: "bf_request",
        groupKey: `bf_request:${viewer.id}`,
        actorId: viewer.id,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [notifications.recipientId, notifications.groupKey],
        set: { readAt: null, updatedAt: now },
      }),
  ])
  wantPush([otherId])
  return "requested"
}

export async function bfAccept(
  db: Db,
  input: { viewer: Viewer; fromId: number; now: number },
): Promise<BfResult> {
  const { viewer, fromId, now } = input
  if (!isActive(viewer)) return "not_allowed"
  const people = await load(db, [viewer.id, fromId])
  const me = people.get(viewer.id)
  const asker = people.get(fromId)
  if (!me || !asker || asker.status !== "active") return "not_found"
  const known = await facts(db, fromId, viewer.id)
  if (!known.aAskedB) return "no_request"
  const plan = planPairing({
    a: asker,
    b: me,
    friends: known.friends,
    pairedBefore: known.pairedBefore,
  })
  if (!plan.ok) return plan.problem
  try {
    await applyPairing(db, plan.plan, now)
  } catch (error) {
    if (isGuardFailure(error)) return "gone"
    throw error
  }
  return "paired"
}

/** Decline someone's request, or take back your own. */
export async function bfDrop(
  db: Db,
  input: { viewer: Viewer; otherId: number; which: "decline" | "cancel" },
): Promise<BfResult> {
  const [from, to] =
    input.which === "decline"
      ? [input.otherId, input.viewer.id]
      : [input.viewer.id, input.otherId]
  await db.batch([
    db
      .delete(bfRequests)
      .where(and(eq(bfRequests.fromId, from), eq(bfRequests.toId, to))),
    db
      .delete(notifications)
      .where(
        and(
          eq(notifications.recipientId, to),
          eq(notifications.groupKey, `bf_request:${from}`),
        ),
      ),
  ])
  return "done"
}

/** End your best friendship alone: a solo card and a 💔. */
export async function bfEnd(
  db: Db,
  input: { viewer: Viewer; otherId: number; now: number },
): Promise<BfResult> {
  const { viewer, now } = input
  if (!isActive(viewer)) return "not_allowed"
  const people = await load(db, [viewer.id])
  const me = people.get(viewer.id)
  if (!me) return "not_found"
  const plan = planBreakup(me, input.otherId)
  if (!plan.ok) return plan.problem
  await db.batch([
    assertInBatch(
      db,
      sql`(SELECT best_friend_id FROM users WHERE id = ${viewer.id}) = ${input.otherId}`,
    ),
    ...endingStatements(db, { endings: [plan.ending] }, new Map(), now, false),
  ])
  return "done"
}
