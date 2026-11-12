/**
 * The manifest's share_target, when the service worker isn't there to catch
 * it (the first visit, or a browser without one): the shared words open in
 * the composer. Photos need the worker (service-worker.ts), so they're
 * dropped here.
 */
import { redirect } from "@sveltejs/kit"
import type { RequestHandler } from "./$types"

export const POST: RequestHandler = async ({ request }) => {
  const form = await request.formData().catch(() => null)
  const text = ["title", "text", "url"]
    .map((key) => form?.get(key))
    .filter(
      (value): value is string =>
        typeof value === "string" && value.trim() !== "",
    )
    .join(" ")
    .slice(0, 2000)
  redirect(303, text ? `/?text=${encodeURIComponent(text)}#fh-compose` : "/")
}

export const GET: RequestHandler = () => redirect(303, "/")
