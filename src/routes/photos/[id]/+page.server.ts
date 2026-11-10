import { error, fail, redirect } from "@sveltejs/kit"
import { env } from "cloudflare:workers"
import { can } from "#lib/domain/permissions.ts"
import { db } from "#lib/server/db/index.ts"
import { drainTrash } from "#lib/server/media.ts"
import {
  deletePhoto,
  photoById,
  setCaption,
} from "#lib/server/services/photos.ts"
import { interactionsFor } from "#lib/server/services/comments.ts"
import type { Actions, PageServerLoad } from "./$types"

function photoId(raw: string) {
  const id = Number(raw)
  if (!Number.isSafeInteger(id) || id <= 0) error(404)
  return id
}

export const load: PageServerLoad = async ({ params, locals }) => {
  const photo = await photoById(db(), photoId(params.id))
  if (!photo) error(404)
  const me = locals.user!
  const extras = (
    await interactionsFor(db(), me, [
      { id: photo.id, ownerId: photo.uploaderId },
    ])
  ).get(photo.id)!
  return {
    now: Date.now(),
    photo,
    mine: extras.mine,
    comments: extras.comments,
    canEdit: can(me, "edit", { kind: "photo", uploaderId: photo.uploaderId }),
    canDelete: can(me, "delete", {
      kind: "photo",
      uploaderId: photo.uploaderId,
      albumOwnerId: photo.albumOwnerId,
    }),
  }
}

export const actions: Actions = {
  caption: async ({ params, locals, request }) => {
    const caption = String((await request.formData()).get("caption") ?? "")
    const result = await setCaption(
      db(),
      locals.user!,
      photoId(params.id),
      caption,
    )
    if (result === "not_found") error(404)
    if (result === "not_allowed") error(403)
    if (result === "too_long") return fail(400, { problem: result, caption })
    return { saved: true }
  },
  delete: async ({ params, locals }) => {
    const result = await deletePhoto(db(), locals.user!, photoId(params.id))
    if (!result.ok) error(result.problem === "not_found" ? 404 : 403)
    await drainTrash(db(), env.MEDIA)
    redirect(303, result.albumId ? `/albums/${result.albumId}` : "/albums")
  },
}
