/**
 * "3 min sedan" / "igår" style times. OPUI has no relative-time element (and
 * none is planned), so this is ours: Intl.RelativeTimeFormat, absolute date
 * after a week.
 */
import { DAY, HOUR, MINUTE } from "./time.ts"

export function relativeTime(
  then: number,
  now: number,
  locale: string,
): string {
  const tag = locale === "sv" ? "sv-SE" : "en-GB"
  const diff = then - now
  const abs = Math.abs(diff)
  const rtf = new Intl.RelativeTimeFormat(tag, {
    numeric: "auto",
    style: "short",
  })
  if (abs < MINUTE) return rtf.format(0, "second")
  if (abs < HOUR) return rtf.format(Math.round(diff / MINUTE), "minute")
  if (abs < DAY) return rtf.format(Math.round(diff / HOUR), "hour")
  if (abs < 7 * DAY) return rtf.format(Math.round(diff / DAY), "day")
  return new Intl.DateTimeFormat(tag, {
    day: "numeric",
    month: "short",
    year:
      new Date(then).getFullYear() === new Date(now).getFullYear()
        ? undefined
        : "numeric",
    timeZone: "Europe/Stockholm",
  }).format(then)
}
