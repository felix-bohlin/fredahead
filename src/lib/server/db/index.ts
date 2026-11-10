import { env } from "cloudflare:workers"
import { type Db, getDb } from "./client.ts"

let instance: Db | undefined

/** The app's database (D1 binding `DB`), created once per isolate. */
export function db(): Db {
  instance ??= getDb(env.DB)
  return instance
}
