import { describe, expect, it } from "vite-plus/test"
import {
  checkRequest,
  planBreakup,
  planPairing,
  type PersonState,
  wouldDrop,
} from "./best-friends.ts"

const p = (id: number, bestFriendId: number | null = null): PersonState => ({
  id,
  bestFriendId,
})

describe("asking", () => {
  it("needs a friend who isn't already your best friend", () => {
    expect(checkRequest({ from: p(1), to: p(1), friends: true })).toBe("self")
    expect(checkRequest({ from: p(1), to: p(2), friends: false })).toBe(
      "not_friends",
    )
    expect(checkRequest({ from: p(1, 2), to: p(2, 1), friends: true })).toBe(
      "already",
    )
    expect(checkRequest({ from: p(1, 3), to: p(2), friends: true })).toBeNull()
  })

  it("warns who you'd drop", () => {
    expect(wouldDrop(p(1, 3), 2)).toBe(3)
    expect(wouldDrop(p(1, 2), 2)).toBeNull()
    expect(wouldDrop(p(1), 2)).toBeNull()
  })
})

describe("pairing up", () => {
  it("is a plain new pair when nobody is dropped", () => {
    const result = planPairing({
      a: p(1),
      b: p(2),
      friends: true,
      pairedBefore: false,
    })
    expect(result).toEqual({
      ok: true,
      plan: { a: 1, b: 2, endings: [], event: "new", regained: false },
    })
  })

  it("is regained when they were best friends before", () => {
    const result = planPairing({
      a: p(1),
      b: p(2),
      friends: true,
      pairedBefore: true,
    })
    expect(result.ok && result.plan.event).toBe("regained")
  })

  it("ends both sides' current best friendships, one card each", () => {
    // Salman (1) drops Mudasir (3); Erik (2) drops Olle (4).
    const result = planPairing({
      a: p(1, 3),
      b: p(2, 4),
      friends: true,
      pairedBefore: false,
    })
    expect(result).toEqual({
      ok: true,
      plan: {
        a: 1,
        b: 2,
        endings: [
          { dropper: 1, ex: 3 },
          { dropper: 2, ex: 4 },
        ],
        event: "endings",
        regained: false,
      },
    })
  })

  it("keeps the regained flag on cards too", () => {
    const result = planPairing({
      a: p(1, 3),
      b: p(2),
      friends: true,
      pairedBefore: true,
    })
    expect(result.ok && result.plan).toMatchObject({
      event: "endings",
      regained: true,
      endings: [{ dropper: 1, ex: 3 }],
    })
  })

  it("refuses strangers and existing pairs", () => {
    expect(
      planPairing({ a: p(1), b: p(2), friends: false, pairedBefore: false }),
    ).toEqual({
      ok: false,
      problem: "not_friends",
    })
    expect(
      planPairing({
        a: p(1, 2),
        b: p(2, 1),
        friends: true,
        pairedBefore: true,
      }),
    ).toEqual({
      ok: false,
      problem: "already",
    })
  })

  it("keeps everyone exclusive and mutual over random sequences", () => {
    // Simulate the database: apply plans, then check invariants.
    let seed = 42
    const random = () =>
      (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
    const people = new Map<number, PersonState>(
      Array.from({ length: 6 }, (_, i) => [i + 1, p(i + 1)]),
    )
    const history = new Set<string>()
    for (let step = 0; step < 500; step++) {
      const a = people.get(1 + Math.floor(random() * 6))!
      const b = people.get(1 + Math.floor(random() * 6))!
      if (random() < 0.2) {
        const result = planBreakup(a, b.id)
        if (result.ok) {
          a.bestFriendId = null
          people.get(result.ending.ex)!.bestFriendId = null
        }
        continue
      }
      const key = [a.id, b.id].sort().join("-")
      const result = planPairing({
        a,
        b,
        friends: true,
        pairedBefore: history.has(key),
      })
      if (!result.ok) continue
      for (const { dropper, ex } of result.plan.endings) {
        people.get(dropper)!.bestFriendId = null
        people.get(ex)!.bestFriendId = null
      }
      a.bestFriendId = b.id
      b.bestFriendId = a.id
      history.add(key)
      for (const person of people.values()) {
        if (person.bestFriendId === null) continue
        expect(person.bestFriendId).not.toBe(person.id)
        expect(people.get(person.bestFriendId)!.bestFriendId).toBe(person.id)
      }
    }
  })
})

describe("breaking up alone", () => {
  it("only works with your current best friend", () => {
    expect(planBreakup(p(1, 2), 2)).toEqual({
      ok: true,
      ending: { dropper: 1, ex: 2 },
    })
    expect(planBreakup(p(1, 3), 2)).toEqual({
      ok: false,
      problem: "not_best_friends",
    })
    expect(planBreakup(p(1), 2)).toEqual({
      ok: false,
      problem: "not_best_friends",
    })
  })
})
