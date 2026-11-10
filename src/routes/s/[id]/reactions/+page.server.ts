import { error } from "@sveltejs/kit"
import { eq } from "drizzle-orm"
import { db } from "#lib/server/db/index.ts"
import { subjects } from "#lib/server/db/schema.ts"
import { inGroupOf } from "#lib/server/services/groups.ts"
import { inConversationOf } from "#lib/server/services/messages.ts"
import { reactorsOf } from "#lib/server/services/reactions.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ params, locals }) => {
  const id = Number(params.id)
  if (!Number.isSafeInteger(id) || id <= 0) error(404)
  const [subject] = await db()
    .select({ kind: subjects.kind })
    .from(subjects)
    .where(eq(subjects.id, id))
  if (!subject) error(404)
  // Reactions on messages are only for the people in the conversation.
  if (
    (subject.kind === "message" &&
      !(await inConversationOf(db(), id, locals.user!.id))) ||
    (subject.kind === "group_message" &&
      (await inGroupOf(db(), id, locals.user!.id)) === null)
  )
    error(404)
  return {
    back: subject.kind === "photo" ? `/photos/${id}` : `/s/${id}`,
    groups: await reactorsOf(db(), id),
  }
}
