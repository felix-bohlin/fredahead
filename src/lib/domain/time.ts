export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

/** Everyone's in Sweden: server and browser show the same clock. */
export const TIME_ZONE = "Europe/Stockholm"

/** Chat-style time: just "14:05" today, "3 nov. 14:05" before. */
export function shortTime(
  at: number,
  now: number,
  locale: "sv" | "en",
): string {
  const tag = locale === "sv" ? "sv-SE" : "en-GB"
  const day = new Intl.DateTimeFormat(tag, {
    timeZone: TIME_ZONE,
    dateStyle: "short",
  })
  const sameDay = day.format(at) === day.format(now)
  return new Intl.DateTimeFormat(tag, {
    timeZone: TIME_ZONE,
    ...(sameDay ? {} : { day: "numeric", month: "short" }),
    hour: "2-digit",
    minute: "2-digit",
  }).format(at)
}
