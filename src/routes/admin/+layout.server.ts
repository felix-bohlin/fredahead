import { error } from "@sveltejs/kit"
import { canAdminister } from "#lib/domain/permissions.ts"
import type { LayoutServerLoad } from "./$types"

/** Admin pages look like they don't exist to members (actions check again). */
export const load: LayoutServerLoad = ({ locals }) => {
  if (!canAdminister(locals.user)) error(404)
}
