/**
 * Birthdays (everyone's, every year) and the reveal day (rules in
 * domain/birthdays.ts). The layout asks on every full page load, so today's
 * list is cached per isolate for a few minutes.
 */
import { and, eq, or } from "drizzle-orm"
import {
  birthdayKeysToday,
  isBirthday,
  isRevealDay,
  stockholmDay,
} from "#lib/domain/birthdays.ts"
import { newId } from "#lib/domain/ids.ts"
import { MINUTE } from "#lib/domain/time.ts"
import type { Db } from "../db/client.ts"
import { activities, users } from "../db/schema.ts"
import { birthdayPerson, revealDate } from "./birthday.ts"

export type BirthdayPerson = {
  id: number
  username: string
  displayName: string
  avatarKey: string | null
}

let cached: { key: string; at: number; value: BirthdayPerson[] } | undefined

/** Active members whose birthday it is today (Stockholm). */
export async function birthdaysToday(
  db: Db,
  now: number,
  cacheMs = 5 * MINUTE,
): Promise<BirthdayPerson[]> {
  const { year, month, day } = stockholmDay(now)
  const key = `${year}-${month}-${day}`
  if (cached && cached.key === key && Date.now() - cached.at < cacheMs)
    return cached.value
  const keys = birthdayKeysToday(now)
  const value = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      avatarKey: users.avatarKey,
    })
    .from(users)
    .where(
      and(
        eq(users.status, "active"),
        or(
          ...keys.map((k) =>
            and(eq(users.birthdayMonth, k.month), eq(users.birthdayDay, k.day)),
          ),
        ),
      ),
    )
    .orderBy(users.displayName)
  cached = { key, at: Date.now(), value }
  return value
}

/** What the layout shows today: birthdays, and the birthday person on the reveal day. */
export async function celebrations(db: Db, now: number) {
  const [birthdays, date] = await Promise.all([
    birthdaysToday(db, now),
    revealDate(db),
  ])
  const bp = isRevealDay(now, date) ? await birthdayPerson(db) : null
  return {
    birthdays,
    /** On launch day: the site-wide banner for the birthday person. */
    revealDay: bp
      ? {
          username: bp.username,
          displayName: bp.displayName,
          /** Launch day is also their birthday (else it's a belated present). */
          birthday: isBirthday(
            { day: bp.birthdayDay, month: bp.birthdayMonth },
            now,
          ),
        }
      : null,
  }
}

/** The yearly "🎂 Anna fyller år idag" feed event (nightly cron), once a year each. */
export async function announceBirthdays(db: Db, now: number) {
  const people = await birthdaysToday(db, now, 0)
  const { year } = stockholmDay(now)
  for (const person of people)
    await db
      .insert(activities)
      .values({
        id: newId(now),
        kind: "birthday",
        feedClass: "event",
        actorId: person.id,
        coalesceKey: `birthday:${person.id}:${year}`,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
  return people.length
}

/** Forget the cached list (tests, and after someone edits their birthday). */
export function forgetBirthdays() {
  cached = undefined
}
