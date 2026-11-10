/**
 * The shoutbox (rules in domain/shouts.ts). Clients poll for what came after
 * the last id they have, so an open shoutbox reads a handful of rows, not
 * the whole window, each time.
 */
import { and, asc, desc, eq, gt, gte } from "drizzle-orm"
import { idFloor, newId } from "#lib/domain/ids.ts"
import { can, isActive, type Viewer } from "#lib/domain/permissions.ts"
import {
  checkShout,
  SHOUT_COOLDOWN_MS,
  SHOUT_WINDOW,
  type ShoutView,
} from "#lib/domain/shouts.ts"
import type { Db } from "../db/client.ts"
import { notifications, shouts, users } from "../db/schema.ts"
import { mentionNotifications, mentionRecipients } from "./mentions.ts"

export async function postShout(
  db: Db,
  input: { author: Viewer; body: string; now: number },
): Promise<
  | { ok: true; id: number }
  | { ok: false; problem: "empty" | "too_long" | "too_soon" | "not_allowed" }
> {
  const { author, now } = input
  if (!isActive(author)) return { ok: false, problem: "not_allowed" }
  const checked = checkShout(input.body)
  if (!checked.ok) return checked
  // Ids are time-ordered, so "my shouts in the last moment" is a range on the key.
  const [recent] = await db
    .select({ id: shouts.id })
    .from(shouts)
    .where(
      and(
        gte(shouts.id, idFloor(now - SHOUT_COOLDOWN_MS)),
        eq(shouts.authorId, author.id),
      ),
    )
    .limit(1)
  if (recent) return { ok: false, problem: "too_soon" }

  const mentioned = await mentionRecipients(db, checked.body, author.id)
  const id = newId(now)
  await db.batch([
    db
      .insert(shouts)
      .values({ id, authorId: author.id, body: checked.body, createdAt: now }),
    ...mentionNotifications(db, mentioned, {
      actorId: author.id,
      shoutId: id,
      now,
    }),
  ])
  return { ok: true, id }
}

const columns = {
  id: shouts.id,
  body: shouts.body,
  createdAt: shouts.createdAt,
  username: users.username,
  displayName: users.displayName,
  status: users.status,
  avatarKey: users.avatarKey,
}

function toView(row: {
  id: number
  body: string
  createdAt: number
  username: string
  displayName: string
  status: "placeholder" | "active" | "deleted"
  avatarKey: string | null
}): ShoutView {
  const { username, displayName, status, avatarKey, ...shout } = row
  return { ...shout, author: { username, displayName, status, avatarKey } }
}

/**
 * Oldest first. Without `after`: the latest window. With it: only newer
 * shouts (at most a window's worth; a client that far behind starts over).
 */
export async function latestShouts(
  db: Db,
  after?: number,
): Promise<{ shouts: ShoutView[]; complete: boolean }> {
  if (after) {
    const rows = await db
      .select(columns)
      .from(shouts)
      .innerJoin(users, eq(users.id, shouts.authorId))
      .where(gt(shouts.id, after))
      .orderBy(asc(shouts.id))
      .limit(SHOUT_WINDOW + 1)
    if (rows.length <= SHOUT_WINDOW)
      return { shouts: rows.map(toView), complete: false }
  }
  const rows = await db
    .select(columns)
    .from(shouts)
    .innerJoin(users, eq(users.id, shouts.authorId))
    .orderBy(desc(shouts.id))
    .limit(SHOUT_WINDOW)
  return { shouts: rows.reverse().map(toView), complete: true }
}

/** Authors delete their own shouts, admins any. */
export async function deleteShout(
  db: Db,
  viewer: Viewer,
  id: number,
): Promise<"deleted" | "not_found" | "not_allowed"> {
  const [shout] = await db
    .select({ authorId: shouts.authorId })
    .from(shouts)
    .where(eq(shouts.id, id))
  if (!shout) return "not_found"
  if (!can(viewer, "delete", { kind: "shout", authorId: shout.authorId }))
    return "not_allowed"
  await db.batch([
    db.delete(shouts).where(eq(shouts.id, id)),
    // Nobody should be sent to a shout that's gone.
    db
      .delete(notifications)
      .where(eq(notifications.groupKey, `mention:shout:${id}`)),
  ])
  return "deleted"
}
