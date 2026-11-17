/**
 * Random tokens and hashing for sessions, invites, login links and claim
 * links. Only the SHA-256 of a token is ever stored, so a database leak
 * doesn't hand out working links. Uses WebCrypto (Workers and Node alike).
 */

export function randomToken(bytes = 32): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(bytes)))
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  )
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

/**
 * What a passphrase-guarded login link stores: the passphrase hashed with
 * the link's own token, which the database never has. Spaces around the
 * passphrase don't count (phone keyboards add them).
 */
export function passphraseHash(token: string, passphrase: string) {
  return sha256Hex(`${token}\n${passphrase.trim()}`)
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/")
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4)
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0))
}

/** A token as it appears in URLs and cookies: base64url, 32 to 128 chars. */
export function isWellFormedToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(value)
}
