import { fail } from "@sveltejs/kit"
import { endOtherSessions, endSession } from "#lib/server/auth/session.ts"
import { db } from "#lib/server/db/index.ts"
import {
  listCredentials,
  listSessions,
  removeCredential,
} from "#lib/server/services/auth.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ locals, url }) => {
  // The hook guarantees a user on this (non-public) route.
  const me = locals.user!
  const [passkeys, sessionRows] = await Promise.all([
    listCredentials(db(), me.id),
    listSessions(db(), me.id),
  ])
  return {
    newDevice: url.searchParams.has("new"),
    passkeys: passkeys.map((p) => ({
      id: p.id,
      label: p.label,
      synced: p.backedUp,
      createdAt: p.createdAt,
      lastUsedAt: p.lastUsedAt,
    })),
    sessions: sessionRows.map((s) => ({
      id: s.id,
      label: s.uaLabel,
      createdAt: s.createdAt,
      current: s.id === locals.sessionId,
    })),
  }
}

export const actions: Actions = {
  removePasskey: async ({ locals, request }) => {
    const id = String((await request.formData()).get("id") ?? "")
    const result = await removeCredential(db(), locals.user!.id, id)
    if (result === "last") return fail(409, { problem: "last" as const })
    if (result === "not_found")
      return fail(404, { problem: "not_found" as const })
    return { removed: true }
  },

  endSession: async ({ locals, request }) => {
    const id = String((await request.formData()).get("id") ?? "")
    const own = (await listSessions(db(), locals.user!.id)).some(
      (s) => s.id === id,
    )
    if (!own) return fail(404, { problem: "not_found" as const })
    await endSession(db(), id)
    return { ended: true }
  },

  endOthers: async ({ locals }) => {
    await endOtherSessions(db(), locals.user!.id, locals.sessionId!)
    return { ended: true }
  },
}
