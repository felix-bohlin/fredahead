/**
 * Small HMAC-signed cookie values: base64url(JSON) + "." + base64url(HMAC).
 * Used for short-lived state that must not live in D1 (e.g. WebAuthn
 * challenges, so a bot hammering /login can't burn the daily write budget).
 * Every payload carries `exp` (ms); expired or tampered values read as null.
 */
import { fromBase64Url, toBase64Url } from "#lib/domain/tokens.ts"

export async function signValue(
  key: CryptoKey,
  payload: { exp: number },
): Promise<string> {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)))
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(body),
  )
  return `${body}.${toBase64Url(new Uint8Array(mac))}`
}

export async function readSignedValue<T extends { exp: number }>(
  key: CryptoKey,
  value: string | undefined,
  now: number,
): Promise<T | null> {
  if (!value) return null
  const [body, mac, extra] = value.split(".")
  if (!body || !mac || extra !== undefined) return null
  let valid = false
  try {
    // crypto.subtle.verify compares in constant time.
    valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(mac),
      new TextEncoder().encode(body),
    )
  } catch {
    return null
  }
  if (!valid) return null
  try {
    const payload = JSON.parse(
      new TextDecoder().decode(fromBase64Url(body)),
    ) as T
    return typeof payload.exp === "number" && payload.exp > now ? payload : null
  } catch {
    return null
  }
}

export async function importHmacKey(
  raw: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    raw,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  )
}
