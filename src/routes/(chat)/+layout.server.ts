/**
 * Everything chat (/messages, a thread, a group) is one view: the inbox on
 * the side, the open conversation next to it. This feeds the side: the
 * conversations, and the people a new chat can be with (for the dialog).
 */
import { db } from "#lib/server/db/index.ts"
import { chatPeople, conversations } from "#lib/server/services/inbox.ts"
import type { LayoutServerLoad } from "./$types"

export const load: LayoutServerLoad = async ({ locals, depends }) => {
  // "chat:poll" is the view's refresh (threads use it too: one request);
  // "pm:inbox" refreshes the side alone, e.g. after reading.
  depends("chat:poll", "pm:inbox")
  const me = locals.user!
  const [inbox, people] = await Promise.all([
    conversations(db(), me.id),
    chatPeople(db(), me.id),
  ])
  return { inboxNow: Date.now(), inbox, people }
}
