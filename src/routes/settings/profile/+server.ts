import { redirect } from "@sveltejs/kit"
import type { RequestHandler } from "./$types"

/** The profile is edited on the profile itself now; old links land there. */
export const GET: RequestHandler = ({ locals }) =>
  redirect(307, `/u/${locals.user!.username}?edit=1`)
