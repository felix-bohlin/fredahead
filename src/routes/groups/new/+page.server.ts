import { fail, redirect } from "@sveltejs/kit"
import { parseMemberIds } from "#lib/domain/groups.ts"
import { db } from "#lib/server/db/index.ts"
import { createGroup } from "#lib/server/services/groups.ts"
import { members } from "#lib/server/services/profiles.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals, url }) => {
  const me = locals.user!
  const everyone = await members(db())
  // ?with=anna,erik ticks them from the start (e.g. from a thread).
  const preset = new Set((url.searchParams.get("with") ?? "").split(","))
  return {
    people: everyone
      .filter((person) => person.id !== me.id && person.status === "active")
      .map((person) => ({
        id: person.id,
        username: person.username,
        displayName: person.displayName,
        avatarKey: person.avatarKey,
        preset: preset.has(person.username),
      })),
  }
}

export const actions: Actions = {
  default: async ({ locals, request }) => {
    const form = await request.formData()
    const name = String(form.get("name") ?? "")
    const memberIds = parseMemberIds(form.getAll("member"), locals.user!.id)
    const result = await createGroup(db(), {
      creator: locals.user!,
      name,
      memberIds,
      now: Date.now(),
    })
    if (!result.ok)
      return fail(400, { problem: result.problem, name, memberIds })
    redirect(303, `/groups/${result.id}`)
  },
}
