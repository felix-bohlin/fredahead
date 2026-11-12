/**
 * Birthdays and the big day, in Stockholm time (everyone's in Sweden). A
 * birthday is a day and month (no year: nobody's age is shown). People born
 * on 29 February celebrate on the 28th in other years.
 *
 * The reveal (the day the birthday person gets the card) is launch day: an
 * admin setting, a calendar date like "2027-05-14", or null until it's set.
 */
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

const pad = (n: number) => String(n).padStart(2, "0")

/** Is it the reveal day in Stockholm? Never while no date is set. */
export function isRevealDay(now: number, revealDate: string | null): boolean {
  if (!revealDate) return false
  const { year, month, day } = stockholmDay(now)
  return `${year}-${pad(month)}-${pad(day)}` === revealDate
}

/** A reveal date from a form ("YYYY-MM-DD", a real day), or null. */
export function parseRevealDate(raw: string | null | undefined): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw?.trim() ?? "")
  if (!match) return null
  const [year, month, day] = match.slice(1).map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  const real =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  return real && year >= 2000 && year < 2100 ? match[0] : null
}

/** Is a "YYYY-MM-DD" date before today in Stockholm? */
export function isPastDay(date: string, now: number): boolean {
  const { year, month, day } = stockholmDay(now)
  return date < `${year}-${pad(month)}-${pad(day)}`
}

/**
 * A birthday from a form's day and month selects. Both empty means "none";
 * an impossible day (31 April) is null.
 */
export function parseDayMonth(
  day: string,
  month: string,
): { birthdayDay: number | null; birthdayMonth: number | null } | null {
  const d = Number(day)
  const m = Number(month)
  if (!d && !m) return { birthdayDay: null, birthdayMonth: null }
  const valid =
    Number.isInteger(d) &&
    Number.isInteger(m) &&
    m >= 1 &&
    m <= 12 &&
    d >= 1 &&
    d <= new Date(Date.UTC(2000, m, 0)).getUTCDate()
  return valid ? { birthdayDay: d, birthdayMonth: m } : null
}

/** "Fyller år snart": birthdays this many days ahead (today included). */
export const BIRTHDAY_SOON_DAYS = 14

/** Days until the next birthday in Stockholm (0 on the day), or null without one. */
export function daysUntilBirthday(
  birthday: { day: number | null; month: number | null },
  now: number,
): number | null {
  if (!birthday.day || !birthday.month) return null
  const today = stockholmDay(now)
  const start = Date.UTC(today.year, today.month - 1, today.day)
  for (const year of [today.year, today.year + 1]) {
    const day =
      birthday.month === 2 && birthday.day === 29 && !isLeapYear(year)
        ? 28
        : birthday.day
    const at = Date.UTC(year, birthday.month - 1, day)
    if (at >= start) return Math.round((at - start) / (24 * 60 * 60 * 1000))
  }
  return null
}
