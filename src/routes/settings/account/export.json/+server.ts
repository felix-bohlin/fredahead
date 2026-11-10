/** Your data as one JSON file (a download; the page can also zip it with your photos). */
import { error, json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { exportAccount } from "#lib/server/services/account.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async ({ locals, url }) => {
  if (!locals.user) error(401)
  const data = await exportAccount(db(), locals.user.id, url.origin)
  if (!data) error(404)
  const day = data.exportedAt.slice(0, 10)
  return json(data, {
    headers: {
      "content-disposition": `attachment; filename="fredahead-${data.profile.username}-${day}.json"`,
      "cache-control": "private, no-store",
    },
  })
}
