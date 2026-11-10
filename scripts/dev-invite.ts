/**
 * Local only: make an invite link from an existing member, for development
 * and e2e tests (the invites page arrives with profiles).
 *
 *   node scripts/dev-invite.ts --from felix [--base http://localhost:8787] [--persist-to dir]
 */
import { execFileSync } from "node:child_process"
import { parseArgs } from "node:util"
import { INVITE_TTL_MS } from "../src/lib/domain/one-time.ts"
import { randomToken, sha256Hex } from "../src/lib/domain/tokens.ts"
import {
  normalizeUsername,
  usernameProblem,
} from "../src/lib/domain/usernames.ts"

const { values } = parseArgs({
  options: {
    from: { type: "string" },
    base: { type: "string", default: "http://localhost:5173" },
    "persist-to": { type: "string" },
  },
})

const from = normalizeUsername(values.from ?? "")
if (usernameProblem(from)) {
  console.error(`dev-invite: "${from}" isn't a valid username`)
  process.exit(1)
}

const now = Date.now()
const token = randomToken()
const sql = `INSERT INTO invites (token_hash, inviter_id, created_at, expires_at)
  SELECT '${await sha256Hex(token)}', id, ${now}, ${now + INVITE_TTL_MS}
  FROM users WHERE username = '${from}' AND status = 'active';
SELECT changes() AS made;`

const args = [
  "exec",
  "wrangler",
  "d1",
  "execute",
  "DB",
  "--local",
  "--env",
  "dev",
  "--json",
  "--command",
  sql,
]
if (values["persist-to"]) args.push("--persist-to", values["persist-to"])
const output = execFileSync("pnpm", args, {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
})
const results = JSON.parse(output.slice(output.indexOf("["))) as {
  results: { made: number }[]
}[]
if (results.at(-1)?.results[0]?.made !== 1) {
  console.error(`dev-invite: no active member "${from}"`)
  process.exit(1)
}
console.log(`${values.base!.replace(/\/$/, "")}/invite/${token}`)
