/**
 * "Now" for a request. Outside production a cookie can move the clock
 * (`/dev/now?at=2026-12-03T09:00`), to rehearse the reveal and birthdays on a
 * preview or in tests. Production always uses the real time.
 */
import type { Cookies } from "@sveltejs/kit"
import { env } from "cloudflare:workers"

export const FAKE_NOW_COOKIE = "fh_now"

export function canFakeTime(): boolean {
  return env.ENVIRONMENT !== "production"
}

export function requestNow(cookies: Cookies): number {
  if (!canFakeTime()) return Date.now()
  const fake = Number(cookies.get(FAKE_NOW_COOKIE))
  return Number.isSafeInteger(fake) && fake > 0 ? fake : Date.now()
}
