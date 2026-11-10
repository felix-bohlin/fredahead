/**
 * @mentions: who a text mentions (active members only, never the author),
 * and the notifications to put in the same batch as the text itself.
 */
import { and, eq, inArray, ne, notInArray } from "drizzle-orm"
import { newId } from "#lib/domain/ids.ts"
import { mentionTargets } from "#lib/domain/text.ts"
import type { Db } from "../db/client.ts"
import { notifications, users } from "../db/schema.ts"
import { wantPush } from "../push/queue.ts"

/**
 * Active members mentioned in `text`. `skip` is for people who already get a
 * notification for the same thing (the wall owner, the post's author), so
 * nobody hears about one comment twice.
 */
export async function mentionRecipients(
  db: Db,
  text: string,
  authorId: number,
  skip: (number | null)[] = [],
): Promise<number[]> {
  const usernames = mentionTargets(text, "")
  if (!usernames.length) return []
  const others = skip.filter((id): id is number => id !== null)
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        inArray(users.username, usernames),
        eq(users.status, "active"),
        ne(users.id, authorId),
        others.length ? notInArray(users.id, others) : undefined,
      ),
    )
  return rows.map((row) => row.id)
}

/**
 * One "mentioned you" notification per person and thing: editing a text
 * only notifies people it didn't mention before.
 */
export function mentionNotifications(
  db: Db,
  recipients: number[],
  input: { actorId: number; now: number } & (
    | { subjectId: number; shoutId?: never }
    | { shoutId: number; subjectId?: never }
  ),
) {
  const where = input.shoutId
    ? {
        groupKey: `mention:shout:${input.shoutId}`,
        subjectId: null,
        data: { shoutId: input.shoutId },
      }
    : {
        groupKey: `mention:${input.subjectId}`,
        subjectId: input.subjectId!,
        data: null,
      }
  // Part of the caller's batch; a failed batch only means an empty push.
  wantPush(recipients)
  return recipients.map((recipientId) =>
    db
      .insert(notifications)
      .values({
        id: newId(input.now),
        recipientId,
        kind: "mention",
        actorId: input.actorId,
        ...where,
        createdAt: input.now,
        updatedAt: input.now,
      })
      .onConflictDoNothing(),
  )
}
