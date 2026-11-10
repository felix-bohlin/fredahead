import { redirect } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { inbox } from "#lib/server/services/messages.ts"
import { members } from "#lib/server/services/profiles.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals, url }) => {
  // The "new message" picker is a plain GET form.
  const to = url.searchParams.get("to")
  if (to && /^[a-z][a-z0-9_]{2,19}$/.test(to)) redirect(303, `/messages/${to}`)
  const me = locals.user!
  const [conversations, everyone] = await Promise.all([
    inbox(db(), me.id),
    members(db()),
  ])
  return {
    now: Date.now(),
    conversations,
    people: everyone
      .filter((person) => person.id !== me.id && person.status === "active")
      .map((person) => ({
        username: person.username,
        displayName: person.displayName,
      })),
  }
}
