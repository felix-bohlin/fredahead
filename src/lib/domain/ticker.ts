/**
 * "LAJV!": the strip under the header that scrolls the latest shouts and
 * what's happening on the site (new members, birthdays, new friends and
 * bästisar, level-ups, statuses), like the old portals' news tickers.
 * Shouts lead; a happening follows every two shouts.
 */
import type { Mood } from "./moods.ts"

export const TICKER_SHOUTS = 8
export const TICKER_EVENTS = 5

export type TickerPerson = {
  username: string
  displayName: string
  status: "placeholder" | "active" | "deleted"
}

export type TickerItem =
  | {
      kind: "shout"
      id: number
      at: number
      author: TickerPerson
      text: string
    }
  | {
      kind: "joined" | "birthday"
      id: number
      at: number
      actor: TickerPerson
    }
  | {
      kind: "friends" | "bf_new"
      id: number
      at: number
      actor: TickerPerson
      target: TickerPerson
    }
  | {
      kind: "level_up"
      id: number
      at: number
      actor: TickerPerson
      level: number
    }
  | {
      kind: "status"
      id: number
      at: number
      actor: TickerPerson
      text: string
      mood: Mood | null
    }

export type TickerShout = Extract<TickerItem, { kind: "shout" }>
export type TickerEvent = Exclude<TickerItem, TickerShout>

/** Newest first in, mixed out: two shouts, a happening, two shouts… */
export function mixTicker(
  shouts: TickerShout[],
  events: TickerEvent[],
): TickerItem[] {
  const out: TickerItem[] = []
  let s = 0
  let e = 0
  while (s < shouts.length || e < events.length) {
    for (let i = 0; i < 2 && s < shouts.length; i++) out.push(shouts[s++])
    if (e < events.length) out.push(events[e++])
  }
  return out
}
