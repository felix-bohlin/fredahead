import { describe, expect, it } from "vite-plus/test"
import {
  checkShout,
  hasNewShouts,
  SHOUT_COOLDOWN_MS,
  SHOUT_MAX,
  tooSoon,
} from "./shouts.ts"

describe("shouts", () => {
  it("are one trimmed line", () => {
    expect(checkShout("  hej\n\npå   dig  ")).toEqual({
      ok: true,
      body: "hej på dig",
    })
  })

  it("can't be empty or too long", () => {
    expect(checkShout(" \n ")).toEqual({ ok: false, problem: "empty" })
    expect(checkShout("a".repeat(SHOUT_MAX))).toMatchObject({ ok: true })
    expect(checkShout("a".repeat(SHOUT_MAX + 1))).toEqual({
      ok: false,
      problem: "too_long",
    })
  })

  it("have a short cooldown per person", () => {
    expect(tooSoon(null, 1000)).toBe(false)
    expect(tooSoon(1000, 1000 + SHOUT_COOLDOWN_MS - 1)).toBe(true)
    expect(tooSoon(1000, 1000 + SHOUT_COOLDOWN_MS)).toBe(false)
  })

  it("know when something new arrived", () => {
    expect(hasNewShouts(null, null)).toBe(false)
    expect(hasNewShouts(5, null)).toBe(true)
    expect(hasNewShouts(5, 5)).toBe(false)
    expect(hasNewShouts(6, 5)).toBe(true)
  })
})
