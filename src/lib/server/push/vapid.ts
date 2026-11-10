/**
 * VAPID (RFC 8292): how this server identifies itself to browsers' push
 * services. One P-256 key pair, generated on first use and kept in
 * app_settings like the cookie key, so there's nothing to provision.
 * Rotating it means deleting the row (every device then subscribes again).
 *
 * Fredahead sends pushes without a payload (see send.ts), so the only crypto
 * per push service is one ES256 signature an hour: cheap enough for the
 * Workers free plan's 10 ms of CPU.
 */
import { eq } from "drizzle-orm"
import { fromBase64Url, toBase64Url } from "#lib/domain/tokens.ts"
import type { Db } from "../db/client.ts"
import { appSettings } from "../db/schema.ts"

const KEY_NAME = "vapid_key"
/** Who to contact about this sender (a URL, not anyone's email address). */
export const VAPID_SUBJECT = "https://fredahead.party"
const JWT_TTL_S = 12 * 60 * 60
const REUSE_MS = 60 * 60 * 1000

export interface Vapid {
  /** The public key, raw (65 bytes) as base64url: the applicationServerKey. */
  publicKey: string
  privateKey: CryptoKey
}

type Stored = { publicKey: string; privateJwk: JsonWebKey }

let cached: Promise<Vapid> | undefined
const jwts = new Map<string, { token: string; until: number }>()

export function vapid(db: Db): Promise<Vapid> {
  cached ??= load(db).catch((error: unknown) => {
    cached = undefined
    throw error
  })
  return cached
}

async function generate(): Promise<Stored> {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair
  const raw = new Uint8Array(
    (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer,
  )
  return {
    publicKey: toBase64Url(raw),
    privateJwk: (await crypto.subtle.exportKey(
      "jwk",
      pair.privateKey,
    )) as JsonWebKey,
  }
}

async function load(db: Db): Promise<Vapid> {
  // Insert-if-missing: two first requests at once still agree on one key.
  await db
    .insert(appSettings)
    .values({ key: KEY_NAME, value: await generate() })
    .onConflictDoNothing()
  const [row] = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, KEY_NAME))
  const stored = row.value as Stored
  return {
    publicKey: stored.publicKey,
    privateKey: await crypto.subtle.importKey(
      "jwk",
      stored.privateJwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"],
    ),
  }
}

const encode = (value: unknown) =>
  toBase64Url(new TextEncoder().encode(JSON.stringify(value)))

/**
 * The `Authorization` header for one push service (the endpoint's origin).
 * Tokens are reused for an hour per origin and isolate.
 */
export async function vapidAuthorization(
  key: Vapid,
  endpoint: string,
  now = Date.now(),
): Promise<string> {
  const audience = new URL(endpoint).origin
  const reuse = jwts.get(audience)
  if (reuse && reuse.until > now)
    return `vapid t=${reuse.token}, k=${key.publicKey}`
  const unsigned = `${encode({ typ: "JWT", alg: "ES256" })}.${encode({
    aud: audience,
    exp: Math.floor(now / 1000) + JWT_TTL_S,
    sub: VAPID_SUBJECT,
  })}`
  // WebCrypto's ECDSA signature is already r‖s (what JWS wants).
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key.privateKey,
      new TextEncoder().encode(unsigned),
    ),
  )
  const token = `${unsigned}.${toBase64Url(signature)}`
  jwts.set(audience, { token, until: now + REUSE_MS })
  return `vapid t=${token}, k=${key.publicKey}`
}

/** Tests only. */
export function forgetVapid(): void {
  cached = undefined
  jwts.clear()
}

export { fromBase64Url }
