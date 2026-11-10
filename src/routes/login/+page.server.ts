import { redirect } from "@sveltejs/kit"
import { safeBack } from "#lib/domain/redirects.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = ({ locals, url }) => {
  const next = safeBack(url.searchParams.get("next"))
  if (locals.user) redirect(303, next)
  return { next }
}
