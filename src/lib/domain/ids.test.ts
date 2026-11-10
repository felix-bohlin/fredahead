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

  it("idFloor is the lowest id at a time", () => {
    expect(idFloor(now)).toBe(newId(now, () => 0))
  })
})
