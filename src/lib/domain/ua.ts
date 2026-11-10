/**
 * A short, human label for a device from its User-Agent, for the passkey and
 * session lists ("iPhone · Safari"). Best effort; never used for decisions.
 */
export function deviceLabel(
  userAgent: string | null | undefined,
): string | null {
  if (!userAgent) return null
  const ua = userAgent

  const device = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Macintosh|Mac OS X/.test(ua)
          ? "Mac"
          : /Windows/.test(ua)
            ? "Windows"
            : /CrOS/.test(ua)
              ? "Chromebook"
              : /Linux/.test(ua)
                ? "Linux"
                : null

  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /SamsungBrowser\//.test(ua)
      ? "Samsung Internet"
      : /Firefox\/|FxiOS\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : null

  if (device && browser) return `${device} · ${browser}`
  return device ?? browser
}
