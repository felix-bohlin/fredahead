/**
 * The one polling loop (GET /api/pulse): unread notifications and the feed's
 * newest activity id. Cheap by design (one SQL statement, no writes), paced
 * so ~50 people stay far inside the Workers free plan's 100k requests a day.
 */

/** Poll every 30 s while things change, then back off to 1 and 2 minutes. */
export const PULSE_STEPS_MS = [30_000, 60_000, 120_000] as const
/** Unchanged polls before each back-off step. */
const POLLS_PER_STEP = 4

export function nextPulseDelay(input: {
  /** Polls in a row where nothing changed. */
  unchanged: number
  /** The server's minimum (app_settings.pulse_min_ms), to slow everyone down without a deploy. */
  serverMinMs: number
}): number {
  const step = Math.min(
    Math.floor(Math.max(0, input.unchanged) / POLLS_PER_STEP),
    PULSE_STEPS_MS.length - 1,
  )
  return Math.max(PULSE_STEPS_MS[step], input.serverMinMs)
}

/** Newer activities than the top of the feed the viewer is looking at? */
export function hasNewActivity(head: number | null, shownTop: number | null) {
  return head !== null && shownTop !== null && head > shownTop
}
