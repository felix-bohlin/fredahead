import { fail, redirect } from "@sveltejs/kit"
import { canCreateSharedAlbum } from "#lib/domain/permissions.ts"
import { db } from "#lib/server/db/index.ts"
import { allAlbums, createAlbum } from "#lib/server/services/photos.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals }) => {
  const albums = await allAlbums(db())
  return {
    shared: albums.filter((album) => album.kind === "shared"),
    personal: albums.filter((album) => album.kind === "personal"),
    canCreateShared: canCreateSharedAlbum(locals.user),
  }
}

export const actions: Actions = {
  create: async ({ locals, request }) => {
    const form = await request.formData()
    const title = String(form.get("title") ?? "")
    const result = await createAlbum(db(), {
      viewer: locals.user!,
      title,
      shared: form.get("shared") === "on",
      now: Date.now(),
    })
    if (!result.ok) return fail(400, { problem: result.problem, title })
    redirect(303, `/albums/${result.id}`)
  },
}
