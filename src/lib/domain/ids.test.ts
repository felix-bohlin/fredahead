import { describe, expect, it } from "vite-plus/test"
import { idFloor, idTime, newId } from "./ids.ts"

describe("ids", () => {
  const now = Date.UTC(2026, 11, 3, 12, 0, 0)

  it("encodes the creation time", () => {
    expect(idTime(newId(now, () => 0.999))).toBe(now)
    expect(idTime(newId(now, () => 0))).toBe(now)
  })

  it("sorts by time, then randomness", () => {
    expect(newId(now + 1, () => 0)).toBeGreaterThan(newId(now, () => 0.999))
    expect(newId(now, () => 0.5)).toBeGreaterThan(newId(now, () => 0.1))
  })

  it("stays a safe integer for centuries", () => {
    const farFuture = Date.UTC(2240, 0, 1)
    expect(Number.isSafeInteger(newId(farFuture, () => 0.999))).toBe(true)
  })

  it("never repeats an id within an isolate, even with a frozen clock", () => {
    const at = Date.UTC(2026, 11, 3, 13, 0, 0)
    const ids = Array.from({ length: 2000 }, () => newId(at))
    expect(new Set(ids).size).toBe(2000)
    expect(ids.every((id, i) => i === 0 || id > ids[i - 1])).toBe(true)
    // A long run borrows the next few milliseconds, never more.
    expect(idTime(ids[0])).toBe(at)
    expect(idTime(ids.at(-1)!)).toBeLessThanOrEqual(at + 2)
  })

  it("idFloor is the lowest id at a time", () => {
    expect(idFloor(now)).toBe(newId(now, () => 0))
  })
})
