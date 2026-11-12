import { describe, expect, it } from "vite-plus/test"
import { KRYPIN_DAYS, krypin, type KrypinFacts, showKrypin } from "./krypin.ts"

const DAY = 24 * 60 * 60 * 1000
const fresh: KrypinFacts = {
  createdAt: 0,
  hasAvatar: false,
  hasPresentation: false,
  friends: 0,
  wallPostsWritten: 0,
  hasPush: false,
}

describe("krypin", () => {
  it("counts what's done, in order", () => {
    const state = krypin({
      ...fresh,
      hasAvatar: true,
      friends: 2,
      wallPostsWritten: 1,
    })
    expect(state.steps.map((one) => [one.step, one.done])).toEqual([
      ["avatar", true],
      ["presentation", false],
      ["friends", false],
      ["wall", true],
      ["install", false],
      ["push", false],
    ])
    expect(state.done).toBe(2)
    expect(state.total).toBe(6)
  })

  it("needs three friends", () => {
    expect(krypin({ ...fresh, friends: 3 }).steps[2].done).toBe(true)
  })
})

describe("showKrypin", () => {
  it("shows for new members with steps left", () => {
    expect(showKrypin(fresh, DAY, false)).toBe(true)
  })

  it("hides once hidden, after the first weeks, or when all is done", () => {
    expect(showKrypin(fresh, DAY, true)).toBe(false)
    expect(showKrypin(fresh, (KRYPIN_DAYS + 1) * DAY, false)).toBe(false)
    const all = {
      ...fresh,
      hasAvatar: true,
      hasPresentation: true,
      friends: 5,
      wallPostsWritten: 2,
      hasPush: true,
    }
    // Installing is judged in the browser, so it doesn't keep the card up.
    expect(showKrypin(all, DAY, false)).toBe(false)
  })
})
