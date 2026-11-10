/**
 * Members-only images from R2 (the hooks guard answers 401 to anyone else).
 * Keys are random and never reused, so browsers keep them for a year and
 * revalidate with the ETag after that.
 */
import { error } from "@sveltejs/kit"
import { env } from "cloudflare:workers"
import { MEDIA_PATH } from "#lib/domain/images.ts"
import { MEDIA_CACHE_CONTROL } from "#lib/server/media.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async ({ params, request }) => {
  if (!MEDIA_PATH.test(params.key)) error(404)
  const object = await env.MEDIA.get(params.key, { onlyIf: request.headers })
  if (!object) error(404)

  const headers = new Headers()
  object.writeHttpMetadata(headers)
  headers.set("etag", object.httpEtag)
  headers.set("cache-control", MEDIA_CACHE_CONTROL)
  headers.set("content-disposition", "inline")
  if (!("body" in object) || !object.body)
    return new Response(null, { status: 304, headers })
  headers.set("content-length", String(object.size))
  return new Response(object.body, { headers })
}
