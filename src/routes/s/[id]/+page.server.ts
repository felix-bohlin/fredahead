/**
 * Permalink for anything with a subject id: posts show here; photos redirect
 * to their photo page (comments will point at their parent).
 */
import { error, fail, redirect } from "@sveltejs/kit"
import { eq } from "drizzle-orm"
import { can } from "#lib/domain/permissions.ts"
import { safeBack } from "#lib/domain/redirects.ts"
import { db } from "#lib/server/db/index.ts"
import { subjects } from "#lib/server/db/schema.ts"
import { editPost, postById } from "#lib/server/services/posts.ts"
import { deletePost } from "#lib/server/services/profiles.ts"
import type { Actions, PageServerLoad } from "./$types"

function subjectId(raw: string) {
  const id = Number(raw)
  if (!Number.isSafeInteger(id) || id <= 0) error(404)
  return id
}

export const load: PageServerLoad = async ({ params, locals, url }) => {
  const id = subjectId(params.id)
  const [subject] = await db()
    .select({ kind: subjects.kind })
    .from(subjects)
    .where(eq(subjects.id, id))
  if (!subject) error(404)
  if (subject.kind === "photo") redirect(303, `/photos/${id}`)
  if (subject.kind !== "post") error(404)

  const post = await postById(db(), id)
  if (!post) error(404)
  const me = locals.user!
  const resource = {
    kind: "post",
    authorId: post.authorId,
    wallOwnerId: post.wallOwnerId,
  } as const
  const canEdit = can(me, "edit", resource)
  return {
    now: Date.now(),
    editing: canEdit && url.searchParams.has("edit"),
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
      canEdit,
      canDelete: can(me, "delete", resource),
    },
  }
}

export const actions: Actions = {
  edit: async ({ params, locals, request }) => {
    const id = subjectId(params.id)
    const body = String((await request.formData()).get("body") ?? "")
    const result = await editPost(db(), {
      viewer: locals.user!,
      postId: id,
      body,
      now: Date.now(),
    })
    if (result === "not_found") error(404)
    if (result === "not_allowed") error(403)
    if (result !== "saved") return fail(400, { problem: result, body })
    redirect(303, `/s/${id}`)
  },
  delete: async ({ params, locals, request }) => {
    const id = subjectId(params.id)
    const back = safeBack((await request.formData()).get("back"))
    const result = await deletePost(db(), locals.user!, id)
    if (result === "not_found") error(404)
    if (result === "not_allowed") error(403)
    // Never send someone back to the page of the post they just deleted.
    redirect(303, back.startsWith(`/s/${id}`) ? "/" : back)
  },
}
