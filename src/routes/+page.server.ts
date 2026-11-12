import { fail, redirect } from "@sveltejs/kit"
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
import { krypin, showKrypin } from "#lib/domain/krypin.ts"
import { krypinFacts } from "#lib/server/services/krypin.ts"
import { isPollInput, parseDuration } from "#lib/domain/polls.ts"
import { createPoll } from "#lib/server/services/polls.ts"
import type { Actions, PageServerLoad } from "./$types"

/** "Klar för nu" on the new member's checklist: hidden on this browser. */
const KRYPIN_COOKIE = "fh_krypin"

export const load: PageServerLoad = async ({ locals, url, cookies }) => {
  // Logged-out visitors get the landing page (no data needed).
  if (!locals.user) return { feed: null, krypin: null }
  const tab = parseTab(url.searchParams.get("tab"))
  const before = parseCursor(url.searchParams.get("before"))
  const pages = before ? 1 : parsePages(url.searchParams.get("pages"))
  const now = Date.now()
  const [page, stars, first] = await Promise.all([
    feedPage(db(), { viewer: locals.user, tab, before, pages }),
    // Only on the top of the feed, not when paging back through it.
    before ? [] : spotlight(db()),
    before ? null : krypinFacts(db(), locals.user.id),
  ])
  const hidden = cookies.get(KRYPIN_COOKIE) === "hidden"
  return {
    feed: { ...page, tab, pages, older: before !== undefined },
    spotlight: stars,
    // A new member's first steps ("Fixa ditt krypin!"), while there are some.
    krypin:
      first && showKrypin(first.facts, now, hidden)
        ? {
            state: krypin(first.facts),
            friends: first.facts.friends,
            inviter: first.inviter,
          }
        : null,
    now,
  }
}

export const actions: Actions = {
  hideKrypin: async ({ cookies }) => {
    cookies.set(KRYPIN_COOKIE, "hidden", {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      httpOnly: true,
    })
    redirect(303, "/")
  },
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
