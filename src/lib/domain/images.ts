/**
 * Image rules shared by the browser (which resizes before uploading) and the
 * server (which only checks what it gets). Pure; no DOM, no Workers APIs.
 *
 * The browser encodes WebP where it can and JPEG where it can't (Safari's
 * canvas has no WebP encoder), so the server accepts exactly those two.
 */

export type ImageKind = "photo" | "avatar"
export type ImageType = "image/webp" | "image/jpeg"

export interface ImageSpec {
  /** Longest side of the full image (avatars are square at exactly this size). */
  full: number
  /** Longest side of the thumbnail. */
  thumb: number
  quality: number
  maxFullBytes: number
  maxThumbBytes: number
}

export const IMAGE_SPECS: Record<ImageKind, ImageSpec> = {
  photo: {
    full: 2048,
    thumb: 480,
    quality: 0.82,
    maxFullBytes: 5_000_000,
    maxThumbBytes: 400_000,
  },
  avatar: {
    full: 512,
    thumb: 128,
    quality: 0.85,
    maxFullBytes: 600_000,
    maxThumbBytes: 100_000,
  },
}

/** Most images one upload request (and one post) may carry. */
export const MAX_PHOTOS_PER_BATCH = 20

export interface Size {
  width: number
  height: number
}

/** Scale down (never up) so the longest side is at most `max`. */
export function fitWithin(size: Size, max: number): Size {
  const longest = Math.max(size.width, size.height)
  if (longest <= max) return { width: size.width, height: size.height }
  const scale = max / longest
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  }
}

/** The centered square to crop for an avatar, in source pixels. */
export function centerSquare(size: Size): {
  x: number
  y: number
  side: number
} {
  const side = Math.min(size.width, size.height)
  return {
    x: Math.floor((size.width - side) / 2),
    y: Math.floor((size.height - side) / 2),
    side,
  }
}

export interface ImageInfo extends Size {
  type: ImageType
}

const ascii = (bytes: Uint8Array, at: number, text: string) =>
  [...text].every((char, i) => bytes[at + i] === char.charCodeAt(0))

/**
 * Reads the type and pixel size from a WebP or JPEG header. Returns null for
 * anything else (or a header too broken to read). Only looks at the first
 * ~64 KB, so it's cheap on the Workers CPU budget.
 */
export function sniffImage(bytes: Uint8Array): ImageInfo | null {
  if (bytes.length >= 30 && ascii(bytes, 0, "RIFF") && ascii(bytes, 8, "WEBP"))
    return sniffWebp(bytes)
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8)
    return sniffJpeg(bytes)
  return null
}

function sniffWebp(b: Uint8Array): ImageInfo | null {
  const valid = (width: number, height: number) =>
    width > 0 && height > 0
      ? { type: "image/webp" as const, width, height }
      : null
  if (ascii(b, 12, "VP8X")) {
    const width = 1 + (b[24] | (b[25] << 8) | (b[26] << 16))
    const height = 1 + (b[27] | (b[28] << 8) | (b[29] << 16))
    return valid(width, height)
  }
  if (ascii(b, 12, "VP8L")) {
    if (b[20] !== 0x2f) return null
    const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)
    return valid(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff))
  }
  if (ascii(b, 12, "VP8 ")) {
    // Frame tag (3 bytes), then the key frame start code 9d 01 2a.
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null
    const width = (b[26] | (b[27] << 8)) & 0x3fff
    const height = (b[28] | (b[29] << 8)) & 0x3fff
    return valid(width, height)
  }
  return null
}

// Start-of-frame markers carry the size (C4, C8 and CC are other things).
const SOF = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
])

function sniffJpeg(b: Uint8Array): ImageInfo | null {
  const end = Math.min(b.length, 65_536)
  let at = 2
  while (at + 4 <= end) {
    if (b[at] !== 0xff) return null
    const marker = b[at + 1]
    // Fill bytes and markers without a length.
    if (marker === 0xff) {
      at += 1
      continue
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2
      continue
    }
    const length = (b[at + 2] << 8) | b[at + 3]
    if (length < 2) return null
    if (SOF.has(marker)) {
      if (at + 9 > b.length) return null
      const height = (b[at + 5] << 8) | b[at + 6]
      const width = (b[at + 7] << 8) | b[at + 8]
      return width > 0 && height > 0
        ? { type: "image/jpeg", width, height }
        : null
    }
    // Start of scan without a frame header first: not a JPEG we can read.
    if (marker === 0xda) return null
    at += 2 + length
  }
  return null
}

export type ImageProblem = "type" | "size" | "dimensions"

/**
 * Checks an uploaded full + thumbnail pair against the spec. The browser did
 * the resizing; this only makes sure nobody skipped it.
 */
export function checkUpload(
  kind: ImageKind,
  full: { info: ImageInfo | null; bytes: number },
  thumb: { info: ImageInfo | null; bytes: number },
): { ok: true; full: ImageInfo } | { ok: false; problem: ImageProblem } {
  const spec = IMAGE_SPECS[kind]
  if (!full.info || !thumb.info) return { ok: false, problem: "type" }
  if (full.bytes > spec.maxFullBytes || thumb.bytes > spec.maxThumbBytes)
    return { ok: false, problem: "size" }
  const longest = (s: Size) => Math.max(s.width, s.height)
  // One pixel of slack for rounding in different canvas implementations.
  if (longest(full.info) > spec.full || longest(thumb.info) > spec.thumb + 1)
    return { ok: false, problem: "dimensions" }
  if (kind === "avatar" && full.info.width !== full.info.height)
    return { ok: false, problem: "dimensions" }
  return { ok: true, full: full.info }
}

/** R2 object keys for an image pair. */
export function mediaKeys(kind: ImageKind, key: string) {
  const prefix = kind === "photo" ? "p" : "a"
  return { full: `${prefix}/${key}/f`, thumb: `${prefix}/${key}/t` }
}

/** Public path for an image (served by /media, members only). */
export function mediaUrl(
  kind: ImageKind,
  key: string,
  variant: "f" | "t" = "t",
): string {
  return `/media/${kind === "photo" ? "p" : "a"}/${key}/${variant}`
}

/** What /media accepts: a prefix, a random key and a variant. */
export const MEDIA_PATH = /^(p|a)\/([A-Za-z0-9_-]{16,64})\/(f|t)$/
