/**
 * The "LAJV!" ticker (domain/ticker.ts): the latest shouts and happenings,
 * and the member count for the counter next to it. A few small indexed
 * reads; the client asks again only when the pulse says something's new.
 */
import { and, count, desc, eq, inArray } from "drizzle-orm"
import { parseMood } from "#lib/domain/moods.ts"
import {
  mixTicker,
  TICKER_EVENTS,
  TICKER_SHOUTS,
  type TickerEvent,
  type TickerItem,
  type TickerPerson,
  type TickerShout,
} from "#lib/domain/ticker.ts"
import type { Db } from "../db/client.ts"
import { activities, shouts, users } from "../db/schema.ts"

const KINDS = [
  "joined",
  "birthday",
  "friends",
  "bf_new",
  "level_up",
  "status",
] as const

const person = {
  id: users.id,
  username: users.username,
  displayName: users.displayName,
  status: users.status,
}

/** Members who count: active ones (not the hidden birthday placeholder). */
export async function memberCount(db: Db): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(users)
    .where(eq(users.status, "active"))
  return row?.n ?? 0
}

export async function ticker(
  db: Db,
): Promise<{ items: TickerItem[]; members: number }> {
  const [shoutRows, eventRows, members] = await Promise.all([
    db
      .select({
        id: shouts.id,
        body: shouts.body,
        at: shouts.createdAt,
        username: users.username,
        displayName: users.displayName,
        status: users.status,
      })
      .from(shouts)
      .innerJoin(users, eq(users.id, shouts.authorId))
      .orderBy(desc(shouts.id))
      .limit(TICKER_SHOUTS),
    db
      .select({
        id: activities.id,
        kind: activities.kind,
        actorId: activities.actorId,
        targetUserId: activities.targetUserId,
        data: activities.data,
        at: activities.updatedAt,
      })
      .from(activities)
      .where(
        and(
          eq(activities.feedClass, "event"),
          inArray(activities.kind, [...KINDS]),
        ),
      )
      .orderBy(desc(activities.id))
      .limit(TICKER_EVENTS),
    memberCount(db),
  ])

  const ids = new Set<number>()
  for (const row of eventRows) {
    if (row.actorId) ids.add(row.actorId)
    if (row.targetUserId) ids.add(row.targetUserId)
  }
  const people = ids.size
    ? await db
        .select(person)
        .from(users)
        .where(inArray(users.id, [...ids]))
    : []
  const byId = new Map<number, TickerPerson>(
    people.map(({ id, ...rest }) => [id, rest]),
  )

  const shoutItems: TickerShout[] = shoutRows.map((row) => ({
    kind: "shout",
    id: row.id,
    at: row.at,
    text: row.body,
    author: {
      username: row.username,
      displayName: row.displayName,
      status: row.status,
    },
  }))

  const eventItems: TickerEvent[] = []
  for (const row of eventRows) {
    const actor = row.actorId ? byId.get(row.actorId) : undefined
    if (!actor || actor.status === "deleted") continue
    const base = { id: row.id, at: row.at, actor }
    const data = (row.data ?? {}) as Record<string, unknown>
    if (row.kind === "joined" || row.kind === "birthday") {
      // The birthday person's hidden placeholder never shows up early.
      if (actor.status !== "active") continue
      eventItems.push({ ...base, kind: row.kind })
    } else if (row.kind === "friends" || row.kind === "bf_new") {
      const target = row.targetUserId ? byId.get(row.targetUserId) : undefined
      if (target && target.status !== "deleted")
        eventItems.push({ ...base, kind: row.kind, target })
    } else if (row.kind === "level_up" && typeof data.level === "number") {
      eventItems.push({ ...base, kind: "level_up", level: data.level })
    } else if (row.kind === "status" && typeof data.text === "string") {
      eventItems.push({
        ...base,
        kind: "status",
        text: data.text,
        mood: parseMood(data.mood),
      })
    }
  }
  return { items: mixTicker(shoutItems, eventItems), members }
}
