import { describe, expect, it } from "vite-plus/test"
import {
  birthdayKeysToday,
  isBirthday,
  isLeapYear,
  isRevealDay,
  stockholmDay,
} from "./birthdays.ts"

describe("Stockholm days", () => {
  it("roll over at Stockholm's midnight, not UTC's", () => {
    // 23:30 UTC on 2 Dec is 00:30 on 3 Dec in Stockholm (CET, UTC+1).
    expect(stockholmDay(Date.UTC(2026, 11, 2, 23, 30))).toEqual({
      year: 2026,
      month: 12,
      day: 3,
    })
    // Summer time (UTC+2): 22:30 UTC on 1 Jul is 00:30 on 2 Jul.
    expect(stockholmDay(Date.UTC(2026, 6, 1, 22, 30)).day).toBe(2)
  })

  it("know the reveal day", () => {
    expect(isRevealDay(Date.UTC(2026, 11, 2, 22, 59))).toBe(false)
    expect(isRevealDay(Date.UTC(2026, 11, 2, 23, 0))).toBe(true)
    expect(isRevealDay(Date.UTC(2026, 11, 3, 22, 59))).toBe(true)
    expect(isRevealDay(Date.UTC(2026, 11, 3, 23, 0))).toBe(false)
  })
})

describe("birthdays", () => {
  const at = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 10)

  it("match day and month, any year", () => {
    expect(isBirthday({ day: 3, month: 12 }, at(2026, 12, 3))).toBe(true)
    expect(isBirthday({ day: 3, month: 12 }, at(2031, 12, 3))).toBe(true)
    expect(isBirthday({ day: 4, month: 12 }, at(2026, 12, 3))).toBe(false)
    expect(isBirthday({ day: null, month: null }, at(2026, 12, 3))).toBe(false)
  })

  it("move 29 February to the 28th in other years", () => {
    const leapling = { day: 29, month: 2 }
    expect(isLeapYear(2028)).toBe(true)
    expect(isLeapYear(2100)).toBe(false)
    expect(isLeapYear(2000)).toBe(true)
    expect(isBirthday(leapling, at(2027, 2, 28))).toBe(true)
    expect(isBirthday(leapling, at(2028, 2, 28))).toBe(false)
    expect(isBirthday(leapling, at(2028, 2, 29))).toBe(true)
    expect(isBirthday(leapling, at(2027, 3, 1))).toBe(false)
    expect(birthdayKeysToday(at(2027, 2, 28))).toEqual([
      { day: 28, month: 2 },
      { day: 29, month: 2 },
    ])
    expect(birthdayKeysToday(at(2028, 2, 28))).toEqual([{ day: 28, month: 2 }])
  })
})
