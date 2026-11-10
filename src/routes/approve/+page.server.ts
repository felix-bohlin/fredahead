import { fail, redirect } from "@sveltejs/kit"
import { normalizeCode } from "#lib/domain/device-link.ts"
import { db } from "#lib/server/db/index.ts"
import { pendingDeviceLink } from "#lib/server/services/device-link.ts"
import type { Actions } from "./$types"

export const actions: Actions = {
  default: async ({ request }) => {
    const code = normalizeCode(
      String((await request.formData()).get("code") ?? ""),
    )
    if (!code || !(await pendingDeviceLink(db(), code, Date.now()))) {
      return fail(400, { problem: "unknown" as const })
    }
    redirect(303, `/approve/${code}`)
  },
}
