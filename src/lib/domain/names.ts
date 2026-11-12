/**
 * Possessive forms for names in running text ("Lars vägg", "Annas vägg",
 * "James' wall", "Anna's wall"), so messages don't hard-code an "s".
 */
export function possessive(name: string, locale: "sv" | "en"): string {
  const trimmed = name.trim()
  if (locale === "sv") return /[sxz]$/i.test(trimmed) ? trimmed : `${trimmed}s`
  return /s$/i.test(trimmed) ? `${trimmed}'` : `${trimmed}'s`
}

/** The first word of a display name ("Fredrik Berg Anker" → "Fredrik"). */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? ""
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" })
const firstGrapheme = (text: string) =>
  graphemes.segment(text)[Symbol.iterator]().next().value?.segment ?? ""
const startsWithLetter = /^\p{L}/u

/**
 * Up to two initials for an avatar without a picture ("Anna Andersson" → "AA").
 * Counts whole graphemes, so an emoji or a decomposed "Å" is never cut in
 * half, and skips words that don't start with a letter ("Fredagsgänget 🍕"
 * → "F"). A name with no letters at all keeps its first grapheme ("🍕").
 */
export function initials(name: string): string {
  const words = name.normalize("NFC").trim().split(/\s+/).filter(Boolean)
  const letters = words
    .filter((word) => startsWithLetter.test(word))
    .slice(0, 2)
  if (!letters.length) return words[0] ? firstGrapheme(words[0]) : ""
  return letters.map((word) => firstGrapheme(word).toLocaleUpperCase()).join("")
}
