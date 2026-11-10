import { type SQL, sql } from "drizzle-orm"

/**
 * D1 has no interactive transactions, but a batch is atomic. To make a write
 * conditional on state that might have changed since it was read, put an
 * assertion first in the batch:
 *
 *   await db.batch([
 *     db.run(assertInBatch(sql`(SELECT used_at FROM invites WHERE …) IS NULL`)),
 *     db.insert(users).values(…),
 *     …
 *   ])
 *
 * If the condition is false, the INSERT violates batch_guard's CHECK and the
 * whole batch rolls back. Services catch that with isGuardFailure() and retry
 * once with fresh state, or report a conflict.
 */
export function assertInBatch(condition: SQL): SQL {
  return sql`INSERT INTO batch_guard (ok) SELECT 0 WHERE NOT (${condition})`
}

export function isGuardFailure(error: unknown): boolean {
  return messageOf(error).includes("batch_guard_ok")
}

/** A UNIQUE constraint failure, optionally on a specific index or column. */
export function isUniqueViolation(error: unknown, target?: string): boolean {
  const message = messageOf(error)
  return (
    message.includes("UNIQUE constraint failed") &&
    (target === undefined || message.includes(target))
  )
}

function messageOf(error: unknown): string {
  let message = ""
  for (let e: unknown = error; e; e = (e as { cause?: unknown }).cause) {
    message += ` ${e instanceof Error ? e.message : String(e)}`
  }
  return message
}
