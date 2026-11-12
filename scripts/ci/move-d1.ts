/**
 * CI only (deploy.yml, when the target database doesn't exist yet). Usage:
 *   node scripts/ci/move-d1.ts <from> <to> <location>
 *
 * D1 can't move a database to another region, so this copies one: export
 * <from>, reorder the dump the way a restore does (scripts/restore-drill.ts,
 * which also checks it), create <to> at the location hint, import, then
 * compare every table's row count. If anything fails, <to> is deleted
 * again, so the next deploy retries instead of running on a half copy.
 * <from> is never changed. Without <from> (a brand-new account), it just
 * creates an empty <to>.
 *
 * Writes made to <from> after the export are not copied: deploy.yml runs
 * this right before the Worker deploy to keep that gap short.
 */
import { execFileSync } from "node:child_process"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const [from, to, location] = process.argv.slice(2)
if (!from || !to || !location) {
  console.error("usage: node scripts/ci/move-d1.ts <from> <to> <location>")
  process.exit(2)
}

function wrangler(args: string[]) {
  return execFileSync("pnpm", ["exec", "wrangler", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  })
}

function exists(name: string) {
  try {
    wrangler(["d1", "info", name])
    return true
  } catch {
    return false
  }
}

function query<T>(db: string, sql: string): T[] {
  const out = wrangler([
    "d1",
    "execute",
    db,
    "--remote",
    "--json",
    "--command",
    sql,
  ])
  // Wrangler may print notices before the JSON.
  const json = JSON.parse(out.slice(out.indexOf("["))) as { results: T[] }[]
  return json[0]?.results ?? []
}

function rowCounts(db: string, tables: string[]) {
  // One row, a column per table: D1 caps the terms of a UNION ALL well
  // below the number of tables, but not scalar subqueries.
  const sql = `SELECT ${tables.map((t) => `(SELECT count(*) FROM "${t}") AS "${t}"`).join(", ")}`
  const [row] = query<Record<string, number>>(db, sql)
  return new Map(tables.map((t) => [t, row[t]]))
}

if (!exists(from)) {
  console.log(`No ${from}: creating an empty ${to} in ${location}.`)
  wrangler(["d1", "create", to, "--location", location])
  process.exit(0)
}

const dir = mkdtempSync(join(tmpdir(), "fh-move-"))
const dump = join(dir, "export.sql")
const restore = join(dir, "restore.sql")

console.log(`Exporting ${from}…`)
wrangler(["d1", "export", from, "--remote", "--output", dump])
// Checks the dump in a scratch local database and writes the import order.
execFileSync("node", ["scripts/restore-drill.ts", dump, "--write", restore], {
  stdio: "inherit",
})

console.log(`Creating ${to} in ${location} and importing…`)
wrangler(["d1", "create", to, "--location", location])
try {
  wrangler(["d1", "execute", to, "--remote", "--file", restore, "--yes"])
  const tables = query<{ name: string }>(
    from,
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
  ).map((r) => r.name)
  // A table missing in <to> throws here ("no such table").
  const before = rowCounts(from, tables)
  const after = rowCounts(to, tables)
  // <from> can have gained rows since the export (members are online), so
  // fewer rows in <to> is a warning; more rows means a broken import.
  const wrong = tables.filter((t) => after.get(t)! > before.get(t)!)
  if (wrong.length)
    throw new Error(`more rows than the source: ${wrong.join(", ")}`)
  console.log(`Copied ${tables.length} tables.`)
  for (const t of tables.filter((t) => after.get(t)! < before.get(t)!))
    console.log(
      `::warning::${t}: ${after.get(t)} of ${before.get(t)} rows (written after the export)`,
    )
} catch (error) {
  console.error(`Copy failed, deleting ${to} so the next deploy retries.`)
  wrangler(["d1", "delete", to, "--skip-confirmation"])
  throw error
}
console.log(
  `Done. ${from} is untouched; delete it once ${to} has run for a while.`,
)
