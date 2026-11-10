/**
 * Plain text with a few smart extras (the plan's formatting choice): line
 * breaks, auto-linked URLs and @mentions. Text becomes tokens that the UI
 * renders as elements, never as HTML, so nothing a member types can inject
 * markup.
 */

export type TextToken =
  | { type: "text"; text: string }
  | { type: "break" }
  | { type: "link"; href: string; text: string }
  | { type: "mention"; username: string; text: string }

/** Trailing punctuation that belongs to the sentence, not the URL. */
const TRAILING = /[.,!?;:'")\]]+$/
const PATTERN =
  /(https?:\/\/[^\s<>]+)|(?<![\w@])@([a-z][a-z0-9_]{2,19})(?![a-z0-9_])|(\r?\n)/giu

export function tokenize(input: string): TextToken[] {
  const tokens: TextToken[] = []
  const pushText = (text: string) => {
    if (!text) return
    const last = tokens.at(-1)
    if (last?.type === "text") last.text += text
    else tokens.push({ type: "text", text })
  }

  let index = 0
  for (const match of input.matchAll(PATTERN)) {
    pushText(input.slice(index, match.index))
    index = match.index + match[0].length
    const [whole, url, username] = match
    if (url) {
      const trailing = url.match(TRAILING)?.[0] ?? ""
      const href = url.slice(0, url.length - trailing.length)
      if (isSafeUrl(href)) tokens.push({ type: "link", href, text: href })
      else pushText(href)
      pushText(trailing)
    } else if (username) {
      tokens.push({
        type: "mention",
        username: username.toLowerCase(),
        text: whole,
      })
    } else {
      tokens.push({ type: "break" })
    }
  }
  pushText(input.slice(index))
  return tokens
}

function isSafeUrl(href: string): boolean {
  try {
    const url = new URL(href)
    return url.protocol === "https:" || url.protocol === "http:"
  } catch {
    return false
  }
}

/** Unique usernames mentioned in a text, for notifications. */
export function mentionsIn(input: string): string[] {
  return [
    ...new Set(
      tokenize(input).flatMap((t) =>
        t.type === "mention" ? [t.username] : [],
      ),
    ),
  ]
}

/** Trim, normalize line endings, collapse 3+ blank lines; null if empty or too long. */
export function cleanBody(input: string, maxLength: number): string | null {
  const body = input
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  if (!body || body.length > maxLength) return null
  return body
}

/** Most people one text can notify by @mention (no spamming the whole site). */
export const MAX_MENTIONS = 10

/** Who to notify for a text: mentioned usernames, minus the author, capped. */
export function mentionTargets(text: string, authorUsername: string): string[] {
  return mentionsIn(text)
    .map((username) => username.toLowerCase())
    .filter(
      (username, i, all) =>
        username !== authorUsername && all.indexOf(username) === i,
    )
    .slice(0, MAX_MENTIONS)
}

/** The @word being typed at the cursor, for autocomplete ("" right after "@"). */
export function mentionQueryAt(
  text: string,
  cursor: number,
): { start: number; query: string } | null {
  const before = text.slice(0, cursor)
  const match = /(^|[^\w@])@([a-z0-9_]{0,20})$/i.exec(before)
  if (!match) return null
  return { start: cursor - match[2].length - 1, query: match[2].toLowerCase() }
}

export interface Mentionable {
  username: string
  displayName: string
}

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()

/**
 * Autocomplete for "@query": usernames that start with it first, then names
 * with a word that does, then usernames that contain it. Accents don't
 * matter ("@ase" finds Åse).
 */
export function suggestMentions<T extends Mentionable>(
  people: T[],
  query: string,
  limit = 6,
): T[] {
  const q = fold(query)
  const rank = (person: T) => {
    const username = fold(person.username)
    if (username.startsWith(q)) return 0
    if (
      fold(person.displayName)
        .split(/[\s-]+/)
        .some((word) => word.startsWith(q))
    )
      return 1
    if (username.includes(q)) return 2
    return null
  }
  return people
    .map((person) => ({ person, rank: rank(person) }))
    .filter(
      (entry): entry is { person: T; rank: number } => entry.rank !== null,
    )
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.person.displayName.localeCompare(b.person.displayName, "sv"),
    )
    .slice(0, limit)
    .map((entry) => entry.person)
}
