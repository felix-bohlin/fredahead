import { redirect } from "@sveltejs/kit"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ url }) => {
  // The new-chat dialog's person picker is a plain GET form without JavaScript.
  const to = url.searchParams.get("to")
  if (to && /^[a-z][a-z0-9_]{2,19}$/.test(to)) redirect(303, `/messages/${to}`)
}
