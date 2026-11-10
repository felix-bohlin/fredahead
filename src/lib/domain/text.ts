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
