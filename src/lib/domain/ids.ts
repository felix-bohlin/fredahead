/**
 * Time-ordered integer ids: milliseconds since the epoch × 1024 + 10 random
 * bits. They sort by creation time (so an id doubles as a feed cursor), fit
 * in a JS number until the year ~2248, and let a whole D1 batch, child rows
 * included, be built before it runs.
 */

const RANDOM_SPACE = 1024

let last = 0

export function newId(
  now: number = Date.now(),
  random: () => number = Math.random,
): number {
  const candidate = now * RANDOM_SPACE + Math.floor(random() * RANDOM_SPACE)
  // Injected randomness (tests) stays a pure function.
  if (random !== Math.random) return candidate
  // Within one isolate ids only go up, so several rows built in one request
  // (Workers freeze Date.now() for the whole request) can't repeat an id.
  // A run of them may borrow the next millisecond; order is what matters.
  last = candidate > last ? candidate : last + 1
  return last
}

/** The millisecond timestamp an id was created at. */
export function idTime(id: number): number {
  return Math.floor(id / RANDOM_SPACE)
}

/** The smallest id that could have been created at `time`; handy for cursors. */
export function idFloor(time: number): number {
  return time * RANDOM_SPACE
}
