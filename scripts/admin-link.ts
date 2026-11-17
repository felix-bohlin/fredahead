/**
 * Make a one-time admin login link (24 h), creating the account first if it
 * doesn't exist (as an admin). For the very first login before any invites,
 * and for anyone who lost every passkey.
 *
 *   pnpm admin:link --username anna --name "Anna Andersson"           (local D1)
 *   node scripts/admin-link.ts --target production --username anna    (CI only)
 *   node scripts/admin-link.ts --target preview --username anna --base https://pr-3.fredahead.party
 *
 * Only the token's SHA-256 goes into the database. The link itself is printed,
 * or, in GitHub Actions, written to the run summary instead of the log.
 *
 * Production and preview links need a passphrase, from ADMIN_LINK_PASSPHRASE
 * (the workflow reads the secret of that name): a run summary is public in a
 * public repo, so the link alone mustn't be enough. Opening it asks for the
 * passphrase; five wrong ones use the link up. `--passphrase` sets one for a
 * local link too.
 */
import { execFileSync } from "node:child_process"
import { appendFileSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { parseArgs } from "node:util"
import { newId } from "../src/lib/domain/ids.ts"
import { ADMIN_LINK_TTL_MS } from "../src/lib/domain/one-time.ts"
import {
  passphraseHash,
  randomToken,
  sha256Hex,
} from "../src/lib/domain/tokens.ts"
import {
  normalizeDisplayName,
  normalizeUsername,
  usernameProblem,
} from "../src/lib/domain/usernames.ts"

const { values } = parseArgs({
  options: {
    target: { type: "string", default: "local" },
    username: { type: "string" },
    name: { type: "string" },
    base: { type: "string" },
    passphrase: { type: "string" },
    "persist-to": { type: "string" },
  },
})

function die(message: string): never {
  console.error(`admin-link: ${message}`)
  process.exit(1)
}

const target = values.target
if (target !== "local" && target !== "production" && target !== "preview") {
  die(`--target must be local, production or preview (got ${target})`)
}
const username = normalizeUsername(values.username ?? "")
if (usernameProblem(username)) die(`"${username}" isn't a valid username`)
const displayName =
  normalizeDisplayName(values.name || username) ?? die("bad --name")

const sqlString = (text: string) => `'${text.replaceAll("'", "''")}'`
const passphrase = (
  values.passphrase ??
  (target === "local" ? "" : (process.env.ADMIN_LINK_PASSPHRASE ?? ""))
).trim()
if (target !== "local" && !passphrase)
  die(
    "set ADMIN_LINK_PASSPHRASE (in GitHub: the repository secret of that name): production and preview links need a passphrase",
  )

const now = Date.now()
const token = randomToken()
const tokenHash = await sha256Hex(token)
const guard = passphrase ? await passphraseHash(token, passphrase) : null

const sql = [
  // Creates the account only if the username is free; never changes an existing one.
  `INSERT OR IGNORE INTO users (id, username, display_name, role, status, webauthn_handle, created_at)
   VALUES (${newId(now)}, ${sqlString(username)}, ${sqlString(displayName)}, 'admin', 'active', ${sqlString(randomToken(16))}, ${now});`,
  `INSERT INTO admin_login_links (token_hash, user_id, created_by, created_at, expires_at, passphrase_hash)
   SELECT ${sqlString(tokenHash)}, id, NULL, ${now}, ${now + ADMIN_LINK_TTL_MS}, ${guard ? sqlString(guard) : "NULL"}
   FROM users WHERE username = ${sqlString(username)} AND status = 'active';`,
  `SELECT username, display_name, role, status,
     (SELECT COUNT(*) FROM admin_login_links WHERE token_hash = ${sqlString(tokenHash)}) AS links
   FROM users WHERE username = ${sqlString(username)};`,
].join("\n")

const args = [
  "exec",
  "wrangler",
  "d1",
  "execute",
  "DB",
  "--json",
  "--command",
  sql,
]
if (target === "local") {
  args.push("--local", "--env", "dev")
  if (values["persist-to"]) args.push("--persist-to", values["persist-to"])
} else if (target === "production") {
  args.push("--remote")
} else {
  // `wrangler d1` only sees top-level bindings, so point a throwaway config at
  // the preview database (same trick as the preview workflow's migrations).
  const dir = mkdtempSync(join(tmpdir(), "fredahead-"))
  const config = join(dir, "wrangler.json")
  writeFileSync(
    config,
    JSON.stringify({
      name: "fredahead",
      d1_databases: [{ binding: "DB", database_name: "fredahead-preview" }],
    }),
  )
  args.push("--remote", "--config", config)
}

let output: string
try {
  output = execFileSync("pnpm", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  })
} catch {
  die("wrangler d1 execute failed (see above)")
}
const results = JSON.parse(output.slice(output.indexOf("["))) as {
  results: {
    username: string
    display_name: string
    role: string
    status: string
    links: number
  }[]
}[]
const user = results.at(-1)?.results[0]
if (!user) die(`no account "${username}"`)
if (user.status !== "active" || user.links !== 1)
  die(`"${username}" is ${user.status}; no link made`)

const base =
  values.base?.replace(/\/$/, "") ??
  (target === "production"
    ? "https://fredahead.party"
    : target === "local"
      ? "http://localhost:5173"
      : "")
const link = `${base}/l/${token}`
const about = `${user.display_name} (@${user.username}, ${user.role}) on ${target}`

// Remote links go to the run summary, never the log, and work only with the
// passphrase. Local links are printed, also in CI, where the e2e tests read
// them.
if (process.env.GITHUB_STEP_SUMMARY && target !== "local") {
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    [
      `### One-time login link for ${about}`,
      "",
      base ? link : `Open \`/l/${token}\` on your pull request's preview URL.`,
      "",
      "Works once, for 24 hours, with the passphrase in the ADMIN_LINK_PASSPHRASE secret. Open it on the device you want to log in on, then save a passkey there.",
      "",
    ].join("\n"),
  )
  console.log(`Login link for ${about} written to the run summary.`)
} else {
  console.log(
    `Login link for ${about} (works once, 24 h):\n${base ? link : `/l/${token}`}`,
  )
}
