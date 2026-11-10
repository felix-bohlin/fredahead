/** Backslashes and C0/DEL control characters, which can smuggle a second URL or header. */
// oxlint-disable-next-line no-control-regex -- matching control characters is the point
const UNSAFE = /[\\\u0000-\u001f\u007f]/

/**
 * Turn an untrusted "back" value into a same-origin path.
 * Anything that isn't a plain absolute path (protocol-relative, schemes,
 * backslashes, control characters) falls back to "/".
 */
export function safeBack(value: unknown, fallback = "/"): string {
  if (typeof value !== "string") return fallback
  if (!value.startsWith("/") || value.startsWith("//")) return fallback
  if (UNSAFE.test(value)) return fallback
  return value
}
