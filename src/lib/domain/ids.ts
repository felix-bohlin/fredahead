/**
 * Time-ordered integer ids: milliseconds since the epoch × 1024 + 10 random
 * bits. They sort by creation time (so an id doubles as a feed cursor), fit
 * in a JS number until the year ~2248, and let a whole D1 batch, child rows
 * included, be built before it runs.
 */

const RANDOM_SPACE = 1024

export function newId(
  now: number = Date.now(),
  random: () => number = Math.random,
): number {
  return now * RANDOM_SPACE + Math.floor(random() * RANDOM_SPACE)
}

/** The millisecond timestamp an id was created at. */
export function idTime(id: number): number {
  return Math.floor(id / RANDOM_SPACE)
}

/** The smallest id that could have been created at `time`; handy for cursors. */
export function idFloor(time: number): number {
  return time * RANDOM_SPACE
}
