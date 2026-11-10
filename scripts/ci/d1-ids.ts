/**
 * Pins D1 database ids into wrangler.jsonc text. Wrangler can find a D1
 * database by name for `d1` commands, but deploys and Worker Previews need
 * `database_id`. CI creates databases by name, looks their ids up, and pins
 * them into the runner's checkout with this; the ids are never committed.
 */

export interface D1Database {
  uuid: string
  name: string
}

/** Finds the id for each name; names missing from the account map to undefined. */
export function idsByName(
  list: D1Database[],
  names: string[],
): Map<string, string | undefined> {
  return new Map(
    names.map((name) => [name, list.find((db) => db.name === name)?.uuid]),
  )
}

/**
 * Adds `"database_id": "<id>",` after every `"database_name": "<name>",` that
 * doesn't already have one. Returns the new text and how many were pinned.
 */
export function pinDatabaseIds(
  text: string,
  ids: Map<string, string>,
): { text: string; pinned: number } {
  let pinned = 0
  for (const [name, id] of ids) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const pattern = new RegExp(
      `("database_name":\\s*"${escaped}",)(?!\\s*"database_id")`,
      "g",
    )
    text = text.replace(pattern, (match) => {
      pinned++
      return `${match} "database_id": "${id}",`
    })
  }
  return { text, pinned }
}

/** `wrangler d1 list --json` may print a banner first; keep the JSON array. */
export function parseD1List(output: string): D1Database[] {
  const start = output.indexOf("[")
  if (start === -1)
    throw new Error("No JSON array in `wrangler d1 list` output")
  return JSON.parse(output.slice(start)) as D1Database[]
}
