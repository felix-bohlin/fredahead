import { parseCursor } from "#lib/domain/feed.ts"
import { db } from "#lib/server/db/index.ts"
import {
  listNotifications,
  markRead,
} from "#lib/server/services/notifications.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals, url }) => {
  const before = parseCursor(url.searchParams.get("before"))
  return {
    now: Date.now(),
    ...(await listNotifications(db(), locals.user!.id, before)),
  }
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
