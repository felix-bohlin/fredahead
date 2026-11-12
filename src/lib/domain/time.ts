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

export type DayBucket = "today" | "yesterday" | "earlier"

const calendarDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TIME_ZONE,
  dateStyle: "short",
})

/** Idag, Igår or Tidigare, by the Swedish calendar (not 24-hour steps). */
export function dayBucket(at: number, now: number): DayBucket {
  const today = calendarDay.format(now)
  const day = calendarDay.format(at)
  if (day === today) return "today"
  const [year, month, date] = today.split("-").map(Number)
  const yesterday = new Date(Date.UTC(year, month - 1, date - 1))
    .toISOString()
    .slice(0, 10)
  return day === yesterday ? "yesterday" : "earlier"
}
