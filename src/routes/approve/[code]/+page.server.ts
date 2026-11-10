import { fail } from "@sveltejs/kit"
import { formatCode, normalizeCode } from "#lib/domain/device-link.ts"
import { db } from "#lib/server/db/index.ts"
import {
  decideDeviceLink,
  pendingDeviceLink,
} from "#lib/server/services/device-link.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ params, locals }) => {
  const code = normalizeCode(params.code)
  const link = code ? await pendingDeviceLink(db(), code, Date.now()) : null
  return {
    me: locals.user!.displayName,
    link: link && {
      code: formatCode(link.code),
      device: link.requesterLabel,
      where: link.requesterGeo,
      createdAt: link.createdAt,
    },
  }
}

async function decide(code: string, approverId: number, approve: boolean) {
  const normalized = normalizeCode(code)
  if (!normalized) return fail(400, { outcome: "gone" as const })
  const outcome = await decideDeviceLink(db(), {
    code: normalized,
    approverId,
    approve,
    now: Date.now(),
  })
  return outcome === "gone" ? fail(409, { outcome }) : { outcome }
}

export const actions: Actions = {
  approve: ({ params, locals }) => decide(params.code, locals.user!.id, true),
  deny: ({ params, locals }) => decide(params.code, locals.user!.id, false),
}
