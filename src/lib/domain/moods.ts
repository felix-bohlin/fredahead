/**
 * "Mitt humör": an optional mood next to the status line, from a fixed list
 * (the emoji is the picture; the name comes from the messages, mood_<id>).
 * Shown wherever the status is: the profile, hover cards, the member list
 * and the status event in the feed.
 */
export const MOODS = {
  glad: "😄",
  kar: "😍",
  bakis: "🥴",
  sur: "😤",
  pirrig: "🤩",
  uttrakad: "🥱",
  trott: "😴",
  busig: "😜",
  festsugen: "🥳",
  ledsen: "😢",
  nordig: "🤓",
  hungrig: "🍕",
} as const
export type Mood = keyof typeof MOODS

export const MOOD_IDS = Object.keys(MOODS) as Mood[]

/** A mood from a form or a stored row; null for none or anything unknown. */
export function parseMood(value: unknown): Mood | null {
  return typeof value === "string" && Object.hasOwn(MOODS, value)
    ? (value as Mood)
    : null
}

export function moodEmoji(mood: Mood | null | undefined): string | null {
  return mood ? MOODS[mood] : null
}
