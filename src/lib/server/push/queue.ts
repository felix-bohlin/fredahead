/**
 * Who should get a push because of this request. Services call wantPush()
 * right after they write a notification or a message; the request hook
 * (hooks.server.ts) sends them once the response is on its way. Outside a
 * request (tests, the cron Worker) there's no queue and wantPush() does
 * nothing, so services don't need to know where they run.
 */
import { AsyncLocalStorage } from "node:async_hooks"

/** Workers free allows 50 subrequests per request; leave room for the rest. */
export const MAX_PUSH_RECIPIENTS = 30

const queue = new AsyncLocalStorage<Set<number>>()

export function wantPush(userIds: Iterable<number>): void {
  const recipients = queue.getStore()
  if (!recipients) return
  for (const id of userIds) {
    if (recipients.size >= MAX_PUSH_RECIPIENTS) return
    recipients.add(id)
  }
}

/** Runs `fn` with a fresh queue and returns what it collected. */
export async function collectPushes<T>(
  fn: () => Promise<T>,
): Promise<{ value: T; recipients: number[] }> {
  const recipients = new Set<number>()
  const value = await queue.run(recipients, fn)
  return { value, recipients: [...recipients] }
}
