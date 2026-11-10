/**
 * The reaction set (user's choice): the curated eight plus peach and
 * eggplant. 👍 is the one-tap "like". Ids are what's stored; glyphs and
 * labels are for display (labels feed aria-labels like "Hjärta, 3").
 */
export const REACTIONS = [
  { id: "like", glyph: "👍", sv: "Gilla", en: "Like" },
  { id: "heart", glyph: "❤️", sv: "Hjärta", en: "Heart" },
  { id: "joy", glyph: "😂", sv: "Skratt", en: "Laughing" },
  { id: "wow", glyph: "😮", sv: "Wow", en: "Wow" },
  { id: "sad", glyph: "😢", sv: "Ledsen", en: "Sad" },
  { id: "tada", glyph: "🎉", sv: "Hurra", en: "Party" },
  { id: "cake", glyph: "🎂", sv: "Tårta", en: "Cake" },
  { id: "fire", glyph: "🔥", sv: "Eld", en: "Fire" },
  { id: "peach", glyph: "🍑", sv: "Persika", en: "Peach" },
  { id: "eggplant", glyph: "🍆", sv: "Aubergine", en: "Eggplant" },
] as const

export type ReactionId = (typeof REACTIONS)[number]["id"]

export const REACTION_IDS: readonly ReactionId[] = REACTIONS.map((r) => r.id)

export function isReactionId(value: unknown): value is ReactionId {
  return (
    typeof value === "string" &&
    (REACTION_IDS as readonly string[]).includes(value)
  )
}
