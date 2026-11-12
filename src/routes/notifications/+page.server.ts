import { parseCursor } from "#lib/domain/feed.ts"
import { db } from "#lib/server/db/index.ts"
import { bestFriendName } from "#lib/server/services/best-friends.ts"
import {
  listNotifications,
  markRead,
} from "#lib/server/services/notifications.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals, url }) => {
  const before = parseCursor(url.searchParams.get("before"))
  const [list, bestFriend] = await Promise.all([
    listNotifications(db(), locals.user!.id, before),
    bestFriendName(db(), locals.user!.id),
  ])
  // A bästis request answered with yes ends the current one: say so first.
  return { now: Date.now(), ...list, bestFriend }
}

export const actions: Actions = {
  /** Marks read what the page showed (up to its newest), not what arrived since. */
  read: async ({ locals, request }) => {
    const upTo = Number((await request.formData()).get("upTo"))
    if (Number.isSafeInteger(upTo) && upTo > 0)
      await markRead(db(), locals.user!.id, upTo, Date.now())
    return { read: true }
  },
}
