import { redirect } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { groupsOf } from "#lib/server/services/groups.ts"
import { inbox } from "#lib/server/services/messages.ts"
import { members } from "#lib/server/services/profiles.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals, url }) => {
  // The "new message" picker is a plain GET form.
  const to = url.searchParams.get("to")
  if (to && /^[a-z][a-z0-9_]{2,19}$/.test(to)) redirect(303, `/messages/${to}`)
  const me = locals.user!
  const [conversations, groups, everyone] = await Promise.all([
    inbox(db(), me.id),
    groupsOf(db(), me.id),
    members(db()),
  ])
  // Private conversations and groups in one list, newest first.
  const items = [
    ...conversations.map((c) => ({ type: "pm" as const, ...c })),
    ...groups.map((g) => ({ type: "group" as const, ...g })),
  ].sort((a, b) => b.updatedAt - a.updatedAt)
  return {
    now: Date.now(),
    items,
    people: everyone
      .filter((person) => person.id !== me.id && person.status === "active")
      .map((person) => ({
        username: person.username,
        displayName: person.displayName,
      })),
  }
}
