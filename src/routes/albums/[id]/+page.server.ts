import { error, fail, redirect } from "@sveltejs/kit"
import { env } from "cloudflare:workers"
import { can, canAddToAlbum } from "#lib/domain/permissions.ts"
import { db } from "#lib/server/db/index.ts"
import { drainTrash } from "#lib/server/media.ts"
import {
  albumById,
  albumPhotos,
  deleteAlbum,
  renameAlbum,
} from "#lib/server/services/photos.ts"
import type { Actions, PageServerLoad } from "./$types"

function albumId(raw: string) {
  const id = Number(raw)
  if (!Number.isSafeInteger(id) || id <= 0) error(404)
  return id
}

export const load: PageServerLoad = async ({ params, locals, url }) => {
  const album = await albumById(db(), albumId(params.id))
  if (!album) error(404)
  const me = locals.user!
  const before = Number(url.searchParams.get("before")) || undefined
  const page = await albumPhotos(db(), album.id, before)
  const resource = { kind: "album", ownerId: album.ownerId } as const
  return {
    album,
    photos: page.photos,
    more: page.more,
    canAdd: canAddToAlbum(me, album),
    canEdit: can(me, "edit", resource),
    canDelete: can(me, "delete", resource),
  }
}

export const actions: Actions = {
  rename: async ({ params, locals, request }) => {
    const title = String((await request.formData()).get("title") ?? "")
    const result = await renameAlbum(
      db(),
      locals.user!,
      albumId(params.id),
      title,
    )
    if (result === "not_found") error(404)
    if (result !== "renamed") return fail(400, { problem: result, title })
    return { renamed: true }
  },
  delete: async ({ params, locals }) => {
    const result = await deleteAlbum(db(), locals.user!, albumId(params.id))
    if (result === "not_found") error(404)
    if (result === "not_allowed") error(403)
    await drainTrash(db(), env.MEDIA)
    redirect(303, "/albums")
  },
}
