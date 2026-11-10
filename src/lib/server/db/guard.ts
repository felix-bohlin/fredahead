import { type SQL, sql } from "drizzle-orm"
import type { Db } from "./client.ts"
import { batchGuard } from "./schema.ts"

/**
 * D1 has no interactive transactions, but a batch is atomic. To make a write
 * conditional on state that might have changed since it was read, put an
 * assertion first in the batch:
 *
 *   await db.batch([
 *     assertInBatch(db, sql`(SELECT used_at FROM invites WHERE …) IS NULL`),
 *     db.insert(users).values(…),
 *     …
 *   ])
 *
 * If the condition is false, the INSERT violates batch_guard's CHECK and the
 * whole batch rolls back. Services catch that with isGuardFailure() and retry
 * once with fresh state, or report a conflict.
 *
 * Built as INSERT … SELECT (not db.run(sql)): drizzle-orm 0.45's D1 batch
 * can't bind parameters of raw db.run() items.
 */
export function assertInBatch(db: Db, condition: SQL) {
  return db
    .insert(batchGuard)
    .select(sql`SELECT 0 AS ok WHERE NOT (${condition})`)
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
