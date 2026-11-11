/** The "LAJV!" ticker and the member counter (services/ticker.ts). No writes. */
import { json } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { ticker } from "#lib/server/services/ticker.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async () =>
  json(await ticker(db()), { headers: { "cache-control": "no-store" } })
