import { describe, expect, it } from "vite-plus/test"
import {
  birthdayKeysToday,
  daysUntilBirthday,
  isBirthday,
  isLeapYear,
  isPastDay,
  isRevealDay,
  parseDayMonth,
  parseRevealDate,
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

  it("know the reveal day (launch day, set by an admin)", () => {
    const day = "2027-05-14"
    // Summer time: Stockholm's 14 May runs 22:00 UTC on the 13th to 22:00 on the 14th.
    expect(isRevealDay(Date.UTC(2027, 4, 13, 21, 59), day)).toBe(false)
    expect(isRevealDay(Date.UTC(2027, 4, 13, 22, 0), day)).toBe(true)
    expect(isRevealDay(Date.UTC(2027, 4, 14, 21, 59), day)).toBe(true)
    expect(isRevealDay(Date.UTC(2027, 4, 14, 22, 0), day)).toBe(false)
    // No date set: never.
    expect(isRevealDay(Date.UTC(2027, 4, 14, 10), null)).toBe(false)
  })

  it("read a reveal date from a form, real days only", () => {
    expect(parseRevealDate("2027-05-14")).toBe("2027-05-14")
    expect(parseRevealDate(" 2028-02-29 ")).toBe("2028-02-29")
    expect(parseRevealDate("2027-02-29")).toBeNull()
    expect(parseRevealDate("2027-13-01")).toBeNull()
    expect(parseRevealDate("14/05/2027")).toBeNull()
    expect(parseRevealDate("")).toBeNull()
    expect(parseRevealDate(null)).toBeNull()
  })

  it("know a day that has passed", () => {
    const may14 = Date.UTC(2027, 4, 14, 10)
    expect(isPastDay("2027-05-13", may14)).toBe(true)
    expect(isPastDay("2027-05-14", may14)).toBe(false)
    expect(isPastDay("2027-06-01", may14)).toBe(false)
  })
})

describe("birthday fields", () => {
  it("are both empty, or a real day and month", () => {
    expect(parseDayMonth("", "")).toEqual({
      birthdayDay: null,
      birthdayMonth: null,
    })
    expect(parseDayMonth("3", "12")).toEqual({
      birthdayDay: 3,
      birthdayMonth: 12,
    })
    expect(parseDayMonth("29", "2")).toEqual({
      birthdayDay: 29,
      birthdayMonth: 2,
    })
    expect(parseDayMonth("31", "4")).toBeNull()
    expect(parseDayMonth("3", "")).toBeNull()
    expect(parseDayMonth("x", "1")).toBeNull()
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

describe("daysUntilBirthday", () => {
  // 12 Nov 2026, 00:30 in Stockholm.
  const now = Date.UTC(2026, 10, 11, 23, 30)

  it("counts Stockholm days, 0 on the day", () => {
    expect(daysUntilBirthday({ day: 12, month: 11 }, now)).toBe(0)
    expect(daysUntilBirthday({ day: 13, month: 11 }, now)).toBe(1)
    expect(daysUntilBirthday({ day: 1, month: 12 }, now)).toBe(19)
  })

  it("wraps to next year once this year's has passed", () => {
    expect(daysUntilBirthday({ day: 11, month: 11 }, now)).toBe(364)
    expect(daysUntilBirthday({ day: 2, month: 1 }, now)).toBe(51)
  })

  it("moves 29 February to the 28th in other years", () => {
    const feb = Date.UTC(2027, 1, 20, 12, 0)
    expect(daysUntilBirthday({ day: 29, month: 2 }, feb)).toBe(8)
  })

  it("is null without a birthday", () => {
    expect(daysUntilBirthday({ day: null, month: null }, now)).toBe(null)
  })
})
