import { error } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { reactorsFor } from "#lib/server/services/reactions.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ params, locals }) => {
  const id = Number(params.id)
  // Reactions on private messages are only for the two in the conversation.
  const found = await reactorsFor(db(), id, locals.user!.id)
  if (!found) error(404)
  return {
    back: found.kind === "photo" ? `/photos/${id}` : `/s/${id}`,
    groups: found.groups,
  }
}
