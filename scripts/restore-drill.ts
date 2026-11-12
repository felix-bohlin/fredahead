/**
 * Restore drill: loads a D1 SQL export (`wrangler d1 export … --remote`)
 * into a scratch local database, the way a real restore would start, and
 * checks what came back: the file imports, integrity and foreign keys are
 * fine, no migration is missing, and there are members. Prints a Markdown
 * report (the backup workflow puts it in the run summary) and exits 1 when
 * a check fails.
 *
 *   node scripts/restore-drill.ts backup.sql [--allow-empty] [--write restore.sql]
 *
 * The export can't be imported as it is (see sql-dump.ts); `--write` saves
 * the reordered file, which is what a real restore imports.
 */
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { stripVTControlCharacters } from "node:util"
import { restoreOrder } from "./sql-dump.ts"

const file = process.argv[2]
const allowEmpty = process.argv.includes("--allow-empty")
const writeTo = process.argv.includes("--write")
  ? process.argv[process.argv.indexOf("--write") + 1]
  : null
if (!file) {
  console.error(
    "usage: node scripts/restore-drill.ts <export.sql> [--allow-empty]",
  )
  process.exit(2)
}

const dir = mkdtempSync(join(tmpdir(), "fh-drill-"))
const local = ["--local", "--env", "dev", "--persist-to", dir]

function wrangler(args: string[]) {
  return execFileSync("pnpm", ["exec", "wrangler", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })
}

function query<T>(sql: string): T[] {
  const out = wrangler([
    "d1",
    "execute",
    "DB",
    ...local,
    "--json",
    "--command",
    sql,
  ])
  // Wrangler may print notices before the JSON.
  const json = JSON.parse(out.slice(out.indexOf("["))) as { results: T[] }[]
  return json[0]?.results ?? []
}

const failures: string[] = []
const lines: string[] = [`## Restore drill: \`${file}\``, ""]
try {
  const started = Date.now()
  const ordered = join(dir, "restore.sql")
  writeFileSync(ordered, restoreOrder(readFileSync(file, "utf8")))
  if (writeTo) writeFileSync(writeTo, readFileSync(ordered))
  // Remote D1 checks foreign keys row by row during an import (the export's
  // defer_foreign_keys doesn't hold), so the drill imports without it too.
  const strict = join(dir, "restore-strict.sql")
  writeFileSync(
    strict,
    readFileSync(ordered, "utf8").replace(
      /^PRAGMA defer_foreign_keys.*$/gim,
      "",
    ),
  )
  wrangler(["d1", "execute", "DB", ...local, "--file", strict, "--yes"])
  lines.push(
    `- Imported into a scratch database in ${((Date.now() - started) / 1000).toFixed(1)} s.`,
  )

  // D1 allows quick_check (integrity_check is "not authorized").
  const [integrity] = query<{ quick_check: string }>("PRAGMA quick_check")
  if (integrity?.quick_check === "ok")
    lines.push("- Integrity (quick check): ok.")
  else failures.push(`quick check: ${JSON.stringify(integrity)}`)

  const orphans = query<Record<string, unknown>>("PRAGMA foreign_key_check")
  if (!orphans.length) lines.push("- Foreign keys: every reference resolves.")
  else
    failures.push(
      `${orphans.length} rows point at missing rows: ${JSON.stringify(orphans.slice(0, 5))}`,
    )

  const pending = wrangler(["d1", "migrations", "list", "DB", ...local])
  if (/No migrations to apply/i.test(pending))
    lines.push("- Migrations: the backup is at the current schema.")
  else failures.push(`migrations missing from the backup's schema:\n${pending}`)

  const tables = query<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations' ORDER BY name",
  )
  const counts = tables.map(({ name }) => ({
    name,
    rows:
      query<{ n: number }>(`SELECT count(*) AS n FROM "${name}"`)[0]?.n ?? 0,
  }))
  const members =
    query<{ n: number }>(
      "SELECT count(*) AS n FROM users WHERE status = 'active'",
    )[0]?.n ?? 0
  if (members > 0 || allowEmpty) lines.push(`- Active members: ${members}.`)
  else failures.push("no active members: is this the right database?")

  lines.push("", "| Table | Rows |", "| --- | ---: |")
  for (const { name, rows } of counts) lines.push(`| ${name} | ${rows} |`)
} catch (error) {
  // Wrangler prints the actual error as JSON on stdout.
  const err = error as { stdout?: string; stderr?: string; message: string }
  const detail = stripVTControlCharacters(
    [err.stdout, err.stderr].filter(Boolean).join("\n"),
  )
    .split("\n")
    .filter((line) => line.trim() && !/Proxy environment variables/.test(line))
    .join("\n")
  failures.push(`the drill stopped: ${detail || err.message}`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}

if (failures.length) {
  lines.push(
    "",
    "### ❌ Failed",
    "",
    ...failures.map((failure) => `- ${failure}`),
  )
  console.log(lines.join("\n"))
  process.exit(1)
}
lines.push("", "✅ The backup restores.")
console.log(lines.join("\n"))
