/**
 * Birthdays and the big day, in Stockholm time (everyone's in Sweden). A
 * birthday is a day and month (no year: nobody's age is shown). People born
 * on 29 February celebrate on the 28th in other years.
 */
import { REVEAL_DATE } from "#lib/config/reveal.ts"
import { TIME_ZONE } from "./time.ts"

export interface CalendarDay {
  year: number
  month: number
  day: number
}

const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

/** The date in Stockholm at this moment. */
export function stockholmDay(now: number): CalendarDay {
  const [year, month, day] = parts.format(now).split("-").map(Number)
  return { year, month, day }
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function isBirthday(
  birthday: { day: number | null; month: number | null },
  now: number,
): boolean {
  if (!birthday.day || !birthday.month) return false
  const today = stockholmDay(now)
  if (birthday.month === today.month && birthday.day === today.day) return true
  // 29 Feb birthdays move to the 28th when there's no 29th.
  return (
    birthday.month === 2 &&
    birthday.day === 29 &&
    today.month === 2 &&
    today.day === 28 &&
    !isLeapYear(today.year)
  )
}

/** The day/month pairs that have a birthday today (two on 28 Feb in non-leap years). */
export function birthdayKeysToday(
  now: number,
): { day: number; month: number }[] {
  const today = stockholmDay(now)
  const keys = [{ day: today.day, month: today.month }]
  if (today.month === 2 && today.day === 28 && !isLeapYear(today.year))
    keys.push({ day: 29, month: 2 })
  return keys
}

/** Is it the day of the reveal (3 Dec) in Stockholm? */
export function isRevealDay(now: number, revealDate = REVEAL_DATE): boolean {
  const { year, month, day } = stockholmDay(now)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${year}-${pad(month)}-${pad(day)}` === revealDate
}
