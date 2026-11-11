import { fail } from "@sveltejs/kit"
import {
  parseCursor,
  parsePages,
  parsePhotoIds,
  parseTab,
} from "#lib/domain/feed.ts"
import { db } from "#lib/server/db/index.ts"
import { feedPage } from "#lib/server/services/feed.ts"
import { createPost } from "#lib/server/services/posts.ts"
import { spotlight } from "#lib/server/services/profiles.ts"
import { isPollInput, parseDuration } from "#lib/domain/polls.ts"
import { createPoll } from "#lib/server/services/polls.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals, url }) => {
  // Logged-out visitors get the landing page (no data needed).
  if (!locals.user) return { feed: null }
  const tab = parseTab(url.searchParams.get("tab"))
  const before = parseCursor(url.searchParams.get("before"))
  const pages = before ? 1 : parsePages(url.searchParams.get("pages"))
  const [page, stars] = await Promise.all([
    feedPage(db(), { viewer: locals.user, tab, before, pages }),
    // Only on the top of the feed, not when paging back through it.
    before ? [] : spotlight(db()),
  ])
  return {
    feed: { ...page, tab, pages, older: before !== undefined },
    spotlight: stars,
    now: Date.now(),
  }
}

export const actions: Actions = {
  post: async ({ locals, request }) => {
    if (!locals.user) return fail(401)
    const form = await request.formData()
    const body = String(form.get("body") ?? "")
    const photoIds = parsePhotoIds(String(form.get("photoIds") ?? ""))
    const options = form.getAll("option").map(String)
    const ends = parseDuration(form.get("ends") as string | null)
    // Any option filled in makes it a poll (the text is the question).
    const result = isPollInput(options)
      ? await createPoll(db(), {
          author: locals.user,
          question: body,
          options,
          duration: ends,
          photoCount: photoIds.length,
          now: Date.now(),
        })
      : await createPost(db(), {
          author: locals.user,
          body,
          photoIds,
          now: Date.now(),
        })
    if (!result.ok)
      return fail(400, { problem: result.problem, body, options, ends })
    return { posted: result.postId }
  },
}
