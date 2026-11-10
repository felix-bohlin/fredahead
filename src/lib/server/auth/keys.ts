/**
 * The HMAC key for signed cookies. Generated once and kept in app_settings,
 * so there's no secret to provision per environment. It only protects
 * short-lived values (5-minute WebAuthn challenges), and rotating it means
 * deleting the row.
 */
import { eq } from "drizzle-orm"
import { randomToken, fromBase64Url } from "#lib/domain/tokens.ts"
import type { Db } from "../db/client.ts"
import { appSettings } from "../db/schema.ts"
import { importHmacKey } from "./signed.ts"

const KEY_NAME = "cookie_key"
let cached: Promise<CryptoKey> | undefined

export function cookieKey(db: Db): Promise<CryptoKey> {
  cached ??= load(db).catch((error: unknown) => {
    cached = undefined
    throw error
  })
  return cached
}

async function load(db: Db): Promise<CryptoKey> {
  // Insert-if-missing: only the first request ever writes.
  await db
    .insert(appSettings)
    .values({ key: KEY_NAME, value: randomToken(32) })
    .onConflictDoNothing()
  const [row] = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, KEY_NAME))
  return importHmacKey(fromBase64Url(row.value as string))
}

/** Tests only. */
export function forgetCookieKey(): void {
  cached = undefined
}
