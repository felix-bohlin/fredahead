/**
 * Writes the body of felix-bohlin/ui#443 from `docs/opui-log.md`: a pointer
 * to the log and one line per open entry, under a link to its section. The
 * issue is the library's view of the log, so it's derived, never written by
 * hand:
 *
 *   node scripts/opui-index.ts
 *
 * prints the body to write to the issue.
 *
 * The entries are titles, not links: an entry's anchor is its whole heading,
 * and the GitHub tool an agent writes the issue with wrapped every URL of
 * 150 characters or more in backticks (12 Nov), which broke those links.
 */
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const LOG_URL =
  "https://github.com/felix-bohlin/fredahead/blob/main/docs/opui-log.md"

/** A heading's text as GitHub shows it: links and code as their text. */
export function headingText(heading: string): string {
  return heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`/g, "")
    .trim()
}

/**
 * GitHub's anchor for a heading: lower case, everything but letters,
 * numbers, marks, `_`, `-` and spaces dropped, each space a hyphen. An
 * emoji in front leaves its space behind, so those anchors start with `-`.
 */
export function anchor(heading: string): string {
  return headingText(heading)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\p{Pc}\- ]/gu, "")
    .replace(/ /g, "-")
}

type Section = { heading: string; entries: string[] }

/** The `###` sections under `## Open`, each with its `####` entries. */
export function openSections(log: string): Section[] {
  const sections: Section[] = []
  let open = false
  for (const line of log.split("\n")) {
    if (line.startsWith("## ")) open = line === "## Open"
    else if (!open) continue
    else if (line.startsWith("### "))
      sections.push({ heading: line.slice(4), entries: [] })
    else if (line.startsWith("#### "))
      sections.at(-1)?.entries.push(line.slice(5))
  }
  return sections
}

/** The issue body. */
export function index(log: string): string {
  const sections = openSections(log)
  const count = sections.reduce((sum, { entries }) => sum + entries.length, 0)
  const lines = [
    `The OPUI friction log lives in Fredahead: [\`docs/opui-log.md\`](${LOG_URL}). It records what building [Fredahead](https://github.com/felix-bohlin/fredahead), a SvelteKit app on the \`opui-css\` 6.0 prereleases, teaches about Open Props UI. Each entry has what happened, the workaround, what a check against the source showed and a suggestion.`,
    "",
    "This body is the index of the open entries, written by `scripts/opui-index.ts` in Fredahead from the log's headings. Change the log, not this text.",
    "",
    "**Severity:** 🔴 blocker (needed a workaround to ship), 🟠 annoying (cost time), ⚪ nit.",
    "",
    `## Open (${count})`,
  ]
  for (const { heading, entries } of sections) {
    lines.push(
      "",
      `### [${headingText(heading)}](${LOG_URL}#${anchor(heading)})`,
      "",
    )
    if (entries.length === 0) lines.push("- In the log.")
    for (const entry of entries) lines.push(`- ${entry}`)
  }
  lines.push(
    "",
    `What worked well, and the resolved and withdrawn entries, are in [the log](${LOG_URL}) too.`,
    "",
  )
  return lines.join("\n")
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const log = readFileSync(
    new URL("../docs/opui-log.md", import.meta.url),
    "utf8",
  )
  process.stdout.write(index(log))
}
