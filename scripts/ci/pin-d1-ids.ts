/**
 * CI only. Usage:
 *   node scripts/ci/pin-d1-ids.ts fredahead-preview [--optional fredahead]
 *     [--config workers/cron/wrangler.jsonc]
 *
 * Looks the named D1 databases up with `wrangler d1 list --json` and pins
 * their ids into wrangler.jsonc on the runner (and any extra --config
 * files). Required names must exist; names after --optional are skipped
 * with a warning if they don't yet.
 */
import { execFileSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { idsByName, parseD1List, pinDatabaseIds } from "./d1-ids.ts"

const argv = process.argv.slice(2)
// --config <file> (repeatable): more wrangler configs to pin, besides wrangler.jsonc.
const configs = ["wrangler.jsonc"]
const args: string[] = []
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--config") configs.push(argv[++i])
  else args.push(argv[i])
}
const split = args.indexOf("--optional")
const required = split === -1 ? args : args.slice(0, split)
const optional = split === -1 ? [] : args.slice(split + 1)

const output = execFileSync(
  "pnpm",
  ["exec", "wrangler", "d1", "list", "--json"],
  {
    encoding: "utf8",
  },
)
const found = idsByName(parseD1List(output), [...required, ...optional])

const ids = new Map<string, string>()
for (const [name, id] of found) {
  if (id) {
    ids.set(name, id)
  } else if (required.includes(name)) {
    console.error(`D1 database "${name}" not found in the account`)
    process.exit(1)
  } else {
    console.warn(`D1 database "${name}" doesn't exist yet; not pinning it`)
  }
}

for (const file of configs) {
  const { text, pinned } = pinDatabaseIds(readFileSync(file, "utf8"), ids)
  writeFileSync(file, text)
  console.log(
    `${file}: pinned ${pinned} D1 binding(s): ${[...ids.keys()].join(", ")}`,
  )
}
