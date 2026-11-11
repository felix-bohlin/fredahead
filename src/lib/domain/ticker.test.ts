import { describe, expect, it } from "vite-plus/test"
import { mixTicker, type TickerEvent, type TickerShout } from "./ticker.ts"

const who = { username: "anna", displayName: "Anna", status: "active" as const }
const shout = (id: number): TickerShout => ({
  kind: "shout",
  id,
  at: id,
  author: who,
  text: "hej",
})
const joined = (id: number): TickerEvent => ({
  kind: "joined",
  id,
  at: id,
  actor: who,
})

describe("ticker", () => {
  it("leads with shouts, a happening after every two", () => {
    const mixed = mixTicker(
      [shout(1), shout(2), shout(3), shout(4), shout(5)],
      [joined(10), joined(11)],
    )
    expect(mixed.map((item) => item.id)).toEqual([1, 2, 10, 3, 4, 11, 5])
  })

  it("runs out gracefully on either side", () => {
    expect(mixTicker([], [joined(1), joined(2)]).map((i) => i.id)).toEqual([
      1, 2,
    ])
    expect(mixTicker([shout(1)], []).map((i) => i.id)).toEqual([1])
    expect(mixTicker([], [])).toEqual([])
  })
})
