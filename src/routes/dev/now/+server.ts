/**
 * Rehearsals: move this browser's clock for date-based things (the reveal
 * banner, birthdays). `?at=2026-12-03T09:00` sets it, `?reset` clears it.
 * Not in production.
 */
import { error, redirect } from "@sveltejs/kit"
import { safeBack } from "#lib/domain/redirects.ts"
import { canFakeTime, FAKE_NOW_COOKIE } from "#lib/server/clock.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = ({ url, cookies }) => {
  if (!canFakeTime()) error(404)
  const options = { path: "/", httpOnly: true, sameSite: "lax" } as const
  if (url.searchParams.has("reset")) cookies.delete(FAKE_NOW_COOKIE, options)
  else {
    const at = Date.parse(url.searchParams.get("at") ?? "")
    if (!Number.isFinite(at))
      error(
        400,
        "?at=2026-12-03T09:00 (Stockholm time needs an offset, e.g. +01:00)",
      )
    cookies.set(FAKE_NOW_COOKIE, String(at), {
      ...options,
      maxAge: 60 * 60 * 24,
    })
  }
  redirect(303, safeBack(url.searchParams.get("next"), "/"))
}
