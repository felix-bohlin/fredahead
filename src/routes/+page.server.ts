import { fail } from "@sveltejs/kit"
import { parseCursor, parsePhotoIds, parseTab } from "#lib/domain/feed.ts"
import { db } from "#lib/server/db/index.ts"
import { feedPage } from "#lib/server/services/feed.ts"
import { createPost } from "#lib/server/services/posts.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals, url }) => {
  // Logged-out visitors get the landing page (no data needed).
  if (!locals.user) return { feed: null }
  const tab = parseTab(url.searchParams.get("tab"))
  const before = parseCursor(url.searchParams.get("before"))
  const page = await feedPage(db(), { viewer: locals.user, tab, before })
  return {
    feed: { ...page, tab, older: before !== undefined },
    now: Date.now(),
  }
}

export const actions: Actions = {
  post: async ({ locals, request }) => {
    if (!locals.user) return fail(401)
    const form = await request.formData()
    const body = String(form.get("body") ?? "")
    const result = await createPost(db(), {
      author: locals.user,
      body,
      photoIds: parsePhotoIds(String(form.get("photoIds") ?? "")),
      now: Date.now(),
    })
    if (!result.ok) return fail(400, { problem: result.problem, body })
    return { posted: result.postId }
  },
}
