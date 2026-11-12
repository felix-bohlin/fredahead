/**
 * Members-only images from R2 (the hooks guard answers 401 to anyone else).
 * Keys are random and never reused, so browsers keep them for a year.
 *
 * Two layers in front of R2, both after the guard:
 * - Cloudflare's cache in the data center that serves the request, so a
 *   photo one member has seen comes from nearby for the next (a named cache
 *   only this route reads, so nothing reaches it without the guard).
 * - While media moves to the European bucket, an object that isn't there
 *   yet is read from the old one and copied over (the cron copies the rest).
 */
import { error } from "@sveltejs/kit"
import { env, waitUntil } from "cloudflare:workers"
import { MEDIA_PATH } from "#lib/domain/images.ts"
import { MEDIA_CACHE_CONTROL } from "#lib/server/media.ts"
import type { RequestHandler } from "./$types"

/** How long Cloudflare's cache may keep a copy (it evicts rarely used ones sooner). */
const EDGE_CACHE_CONTROL = "public, max-age=31536000, immutable"

export const GET: RequestHandler = async ({ params, request, url }) => {
  if (!MEDIA_PATH.test(params.key)) error(404)
  const key = params.key
  // `caches` only exists in workerd (not in `vite dev`).
  const cache =
    typeof caches === "undefined" ? null : await caches.open("media")
  const cacheKey = new Request(`${url.origin}/media/${key}`)

  const hit = await cache?.match(cacheKey)
  if (hit) return reply(request, hit.headers, hit.body)

  let object = await env.MEDIA.get(key)
  let moved = false
  if (!object && env.MEDIA_OLD) {
    object = await env.MEDIA_OLD.get(key)
    moved = object !== null
  }
  if (!object) error(404)

  const body = await object.arrayBuffer()
  const headers = new Headers()
  object.writeHttpMetadata(headers)
  headers.set("etag", object.httpEtag)
  headers.set("content-length", String(body.byteLength))
  if (moved)
    waitUntil(env.MEDIA.put(key, body, { httpMetadata: object.httpMetadata }))
  if (cache) {
    const cached = new Headers(headers)
    cached.set("cache-control", EDGE_CACHE_CONTROL)
    waitUntil(cache.put(cacheKey, new Response(body, { headers: cached })))
  }
  return reply(request, headers, body)
}

/** The browser's copy: private, cached for a year, 304 when it already has it. */
function reply(
  request: Request,
  stored: Headers,
  body: BodyInit | null,
): Response {
  const headers = new Headers(stored)
  headers.set("cache-control", MEDIA_CACHE_CONTROL)
  headers.set("content-disposition", "inline")
  if (request.headers.get("if-none-match") === headers.get("etag")) {
    headers.delete("content-length")
    return new Response(null, { status: 304, headers })
  }
  return new Response(body, { headers })
}
