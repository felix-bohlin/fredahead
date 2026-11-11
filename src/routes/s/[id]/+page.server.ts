/**
 * Permalink and actions for anything with a subject id. Posts show here;
 * photos redirect to their photo page and comments to their parent. The
 * react/comment/delete actions are what forms all over the app post to,
 * with a `back` to return to (no JavaScript) or refresh in place (with it).
 */
import { error, fail, redirect } from "@sveltejs/kit"
import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { can } from "#lib/domain/permissions.ts"
import { parseReactionChoice } from "#lib/domain/reactions.ts"
import { safeBack } from "#lib/domain/redirects.ts"
import { db } from "#lib/server/db/index.ts"
import { subjects } from "#lib/server/db/schema.ts"
import { drainTrash } from "#lib/server/media.ts"
import {
  addComment,
  commentById,
  deleteComment,
  interactionsFor,
} from "#lib/server/services/comments.ts"
import { inGroupOf } from "#lib/server/services/groups.ts"
import { messageThreadFor } from "#lib/server/services/messages.ts"
import { deletePhoto } from "#lib/server/services/photos.ts"
import { editPost, postById } from "#lib/server/services/posts.ts"
import { deletePost } from "#lib/server/services/profiles.ts"
import { pollsFor, vote } from "#lib/server/services/polls.ts"
import { react } from "#lib/server/services/reactions.ts"
import type { Actions, PageServerLoad } from "./$types"

function subjectId(raw: string) {
  const id = Number(raw)
  if (!Number.isSafeInteger(id) || id <= 0) error(404)
  return id
}

async function kindOf(id: number) {
  const [subject] = await db()
    .select({ kind: subjects.kind })
    .from(subjects)
    .where(eq(subjects.id, id))
  return subject?.kind ?? null
}

export const load: PageServerLoad = async ({ params, locals, url }) => {
  const id = subjectId(params.id)
  const kind = await kindOf(id)
  if (!kind) error(404)
  if (kind === "photo") redirect(303, `/photos/${id}`)
  if (kind === "comment") {
    const comment = await commentById(db(), id)
    if (!comment) error(404)
    redirect(
      303,
      comment.parentKind === "photo"
        ? `/photos/${comment.parentId}#s-${id}`
        : `/s/${comment.parentId}#s-${id}`,
    )
  }
  // Messages (from notifications): to the conversation, for the people in it.
  if (kind === "message") {
    const username = await messageThreadFor(db(), id, locals.user!.id)
    if (!username) error(404)
    redirect(303, `/messages/${username}#s-${id}`)
  }
  if (kind === "group_message") {
    const groupId = await inGroupOf(db(), id, locals.user!.id)
    if (groupId === null) error(404)
    redirect(303, `/groups/${groupId}#s-${id}`)
  }
  if (kind !== "post") error(404)

  const post = await postById(db(), id)
  if (!post) error(404)
  const me = locals.user!
  const resource = {
    kind: "post",
    authorId: post.authorId,
    wallOwnerId: post.wallOwnerId,
  } as const
  const canEdit = can(me, "edit", resource)
  const now = Date.now()
  const [interactions, polls] = await Promise.all([
    interactionsFor(db(), me, [{ id, ownerId: post.authorId }]),
    post.kind === "poll"
      ? pollsFor(db(), me.id, [{ id, endsAt: post.pollEndsAt }], now)
      : null,
  ])
  const extras = interactions.get(id)!
  return {
    now: Date.now(),
    editing: canEdit && url.searchParams.has("edit"),
    /** Where saving or cancelling an edit goes (where "Edit" was pressed). */
    back: safeBack(url.searchParams.get("back"), `/s/${id}`),
    post: {
      id: post.id,
      body: post.body,
      createdAt: post.createdAt,
      editedAt: post.editedAt,
      author: {
        username: post.authorUsername,
        displayName: post.authorName,
        status: post.authorStatus,
        avatarKey: post.authorAvatar,
      },
      wallOwner: post.wallOwnerId
        ? {
            username: post.wallOwnerUsername!,
            displayName: post.wallOwnerName!,
          }
        : null,
      photos: post.photos,
      poll: polls?.get(id) ?? null,
      canEdit,
      canDelete: can(me, "delete", resource),
      reactionCounts: post.reactionCounts ?? {},
      commentCount: post.commentCount,
      mine: extras.mine,
      comments: extras.comments,
    },
  }
}

export const actions: Actions = {
  vote: async ({ params, locals, request }) => {
    const id = subjectId(params.id)
    const form = await request.formData()
    const optionId = Number(form.get("option"))
    if (!Number.isSafeInteger(optionId) || optionId <= 0)
      return fail(400, { problem: "poll_option" as const })
    const result = await vote(db(), {
      viewer: locals.user!,
      postId: id,
      optionId,
      now: Date.now(),
    })
    if (result === "not_found") error(404)
    if (result === "not_allowed") error(403)
    if (result === "closed")
      return fail(409, { problem: "poll_closed" as const })
    // "already" counts as done: a vote is final.
    redirect(303, safeBack(form.get("back"), `/s/${id}`))
  },
  edit: async ({ params, locals, request }) => {
    const id = subjectId(params.id)
    const form = await request.formData()
    const body = String(form.get("body") ?? "")
    const result = await editPost(db(), {
      viewer: locals.user!,
      postId: id,
      body,
      now: Date.now(),
    })
    if (result === "not_found") error(404)
    if (result === "not_allowed") error(403)
    if (result !== "saved") return fail(400, { problem: result, body })
    // Back where the post was edited (the feed, a wall), not its own page.
    redirect(303, safeBack(form.get("back"), `/s/${id}`))
  },

  react: async ({ params, locals, request }) => {
    const id = subjectId(params.id)
    const form = await request.formData()
    const choice = parseReactionChoice(form.get("reaction"))
    if (!choice) return fail(400, { problem: "reaction" as const })
    const result = await react(db(), {
      viewer: locals.user!,
      subjectId: id,
      emoji: choice.emoji,
      on: choice.on,
      now: Date.now(),
    })
    if (result === "not_found") error(404)
    if (result === "not_allowed") error(403)
    redirect(303, safeBack(form.get("back"), `/s/${id}`))
  },

  comment: async ({ params, locals, request }) => {
    const id = subjectId(params.id)
    const form = await request.formData()
    const body = String(form.get("body") ?? "")
    const result = await addComment(db(), {
      author: locals.user!,
      parentId: id,
      body,
      now: Date.now(),
    })
    if (!result.ok) {
      if (result.problem === "not_found") error(404)
      if (result.problem === "not_allowed") error(403)
      return fail(400, { problem: result.problem, body })
    }
    redirect(303, safeBack(form.get("back"), `/s/${id}`))
  },

  /** Deletes a post, comment or photo, then goes back (never to what's gone). */
  delete: async ({ params, locals, request }) => {
    const id = subjectId(params.id)
    const back = safeBack((await request.formData()).get("back"))
    const kind = await kindOf(id)
    if (!kind) error(404)
    let ok: boolean
    if (kind === "post") {
      const result = await deletePost(db(), locals.user!, id)
      ok = result === "deleted"
    } else if (kind === "comment") {
      ok = (await deleteComment(db(), locals.user!, id)).ok
    } else if (kind === "photo") {
      ok = (await deletePhoto(db(), locals.user!, id)).ok
      if (ok) await drainTrash(db(), env.MEDIA)
    } else {
      error(404)
    }
    if (!ok) error(403)
    const gone = back.startsWith(`/s/${id}`) || back.startsWith(`/photos/${id}`)
    redirect(303, gone ? "/" : back)
  },
}
