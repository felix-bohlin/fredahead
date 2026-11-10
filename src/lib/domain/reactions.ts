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

export type ReactionCounts = Partial<Record<string, number>>

export interface ReactionPill {
  id: ReactionId
  glyph: string
  name: string
  count: number
  mine: boolean
}

/**
 * The pills under a post: reactions with a count, in catalog order (so they
 * don't jump around), marked with the viewer's own.
 */
export function reactionPills(
  counts: ReactionCounts | null | undefined,
  mine: Iterable<string>,
  locale: "sv" | "en",
): ReactionPill[] {
  const own = new Set(mine)
  return REACTIONS.filter((r) => (counts?.[r.id] ?? 0) > 0).map((r) => ({
    id: r.id,
    glyph: r.glyph,
    name: r[locale],
    count: counts?.[r.id] ?? 0,
    mine: own.has(r.id),
  }))
}

/**
 * A reaction button's value: "<emoji>:add" or "<emoji>:remove". Pressing a
 * pill (or picking from the menu) sends what should happen, so a repeated
 * or late submit can't flip it back.
 */
export function reactionChoice(id: ReactionId, mine: boolean): string {
  return `${id}:${mine ? "remove" : "add"}`
}

export function parseReactionChoice(
  raw: unknown,
): { emoji: ReactionId; on: boolean } | null {
  if (typeof raw !== "string") return null
  const [emoji, action] = raw.split(":")
  if (!isReactionId(emoji) || (action !== "add" && action !== "remove"))
    return null
  return { emoji, on: action === "add" }
}
