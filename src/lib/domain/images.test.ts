import { describe, expect, it } from "vite-plus/test"
import {
  centerSquare,
  checkUpload,
  fitWithin,
  IMAGE_SPECS,
  MEDIA_PATH,
  mediaKeys,
  mediaUrl,
  sniffImage,
} from "./images.ts"

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(
    parts.flatMap((part) =>
      typeof part === "string" ? [...part].map((c) => c.charCodeAt(0)) : part,
    ),
  )
const le24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff]
const le32 = (n: number) => [...le24(n), (n >>> 24) & 0xff]
const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff]
const zeros = (n: number) => Array.from({ length: n }, () => 0)
const fromBase64 = (b64: string) =>
  Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))

describe("fitWithin", () => {
  it("scales the longest side down to the limit and keeps the aspect ratio", () => {
    expect(fitWithin({ width: 4032, height: 3024 }, 2048)).toEqual({
      width: 2048,
      height: 1536,
    })
    expect(fitWithin({ width: 3024, height: 4032 }, 480)).toEqual({
      width: 360,
      height: 480,
    })
  })

  it("never scales up and never reaches zero", () => {
    expect(fitWithin({ width: 300, height: 200 }, 2048)).toEqual({
      width: 300,
      height: 200,
    })
    expect(fitWithin({ width: 10_000, height: 1 }, 480)).toEqual({
      width: 480,
      height: 1,
    })
  })
})

describe("centerSquare", () => {
  it("crops the middle of landscape and portrait images", () => {
    expect(centerSquare({ width: 400, height: 300 })).toEqual({
      x: 50,
      y: 0,
      side: 300,
    })
    expect(centerSquare({ width: 300, height: 401 })).toEqual({
      x: 0,
      y: 50,
      side: 300,
    })
  })
})

describe("sniffImage", () => {
  it("reads a real 1×1 lossy WebP", () => {
    const webp = fromBase64(
      "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=",
    )
    expect(sniffImage(webp)).toEqual({
      type: "image/webp",
      width: 1,
      height: 1,
    })
  })

  it("reads extended (VP8X) and lossless (VP8L) WebP headers", () => {
    const vp8x = bytes(
      "RIFF",
      le32(100),
      "WEBP",
      "VP8X",
      le32(10),
      [0, 0, 0, 0],
      le24(2047),
      le24(1535),
    )
    expect(sniffImage(vp8x)).toEqual({
      type: "image/webp",
      width: 2048,
      height: 1536,
    })
    const bits = (480 - 1) | ((360 - 1) << 14)
    const vp8l = bytes(
      "RIFF",
      le32(100),
      "WEBP",
      "VP8L",
      le32(10),
      [0x2f],
      le32(bits),
      [0, 0, 0, 0, 0],
    )
    expect(sniffImage(vp8l)).toEqual({
      type: "image/webp",
      width: 480,
      height: 360,
    })
  })

  it("reads a real progressive 1×1 JPEG (APP0, DQT, then SOF2)", () => {
    const jpeg = fromBase64(
      "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
    )
    expect(sniffImage(jpeg)).toEqual({
      type: "image/jpeg",
      width: 1,
      height: 1,
    })
  })

  it("reads a baseline JPEG after an EXIF segment", () => {
    const exif = zeros(300)
    const jpeg = bytes(
      [0xff, 0xd8],
      [0xff, 0xe1],
      be16(exif.length + 2),
      exif,
      [0xff, 0xc0],
      be16(17),
      [8],
      be16(1536),
      be16(2048),
      zeros(12),
    )
    expect(sniffImage(jpeg)).toEqual({
      type: "image/jpeg",
      width: 2048,
      height: 1536,
    })
  })

  it("rejects everything else", () => {
    expect(sniffImage(bytes("GIF89a", zeros(30)))).toBeNull()
    expect(sniffImage(bytes([0x89], "PNG", zeros(30)))).toBeNull()
    expect(
      sniffImage(bytes("<svg xmlns='http://www.w3.org/2000/svg'/>")),
    ).toBeNull()
    expect(sniffImage(new Uint8Array())).toBeNull()
    // A JPEG with no frame header before the scan.
    expect(
      sniffImage(bytes([0xff, 0xd8, 0xff, 0xda], be16(8), zeros(8))),
    ).toBeNull()
    // Truncated RIFF.
    expect(sniffImage(bytes("RIFF", le32(4), "WEBP"))).toBeNull()
  })
})

describe("checkUpload", () => {
  const webp = (width: number, height: number) => ({
    type: "image/webp" as const,
    width,
    height,
  })

  it("accepts a resized photo pair", () => {
    expect(
      checkUpload(
        "photo",
        { info: webp(2048, 1536), bytes: 600_000 },
        { info: webp(480, 360), bytes: 40_000 },
      ),
    ).toEqual({ ok: true, full: webp(2048, 1536) })
  })

  it("refuses unknown types, oversized files and skipped resizing", () => {
    expect(
      checkUpload(
        "photo",
        { info: null, bytes: 10 },
        { info: webp(1, 1), bytes: 1 },
      ),
    ).toEqual({ ok: false, problem: "type" })
    expect(
      checkUpload(
        "photo",
        { info: webp(2048, 1536), bytes: IMAGE_SPECS.photo.maxFullBytes + 1 },
        { info: webp(480, 360), bytes: 1 },
      ),
    ).toEqual({ ok: false, problem: "size" })
    expect(
      checkUpload(
        "photo",
        { info: webp(4032, 3024), bytes: 100 },
        { info: webp(480, 360), bytes: 1 },
      ),
    ).toEqual({ ok: false, problem: "dimensions" })
  })

  it("wants square avatars", () => {
    expect(
      checkUpload(
        "avatar",
        { info: webp(512, 400), bytes: 100 },
        { info: webp(128, 100), bytes: 1 },
      ),
    ).toEqual({ ok: false, problem: "dimensions" })
    expect(
      checkUpload(
        "avatar",
        { info: webp(512, 512), bytes: 100 },
        { info: webp(128, 128), bytes: 1 },
      ).ok,
    ).toBe(true)
  })
})

describe("media keys and URLs", () => {
  it("keeps photos and avatars apart and matches the /media pattern", () => {
    const key = "AbCdEfGhIjKlMnOpQrStUv"
    expect(mediaKeys("photo", key)).toEqual({
      full: `p/${key}/f`,
      thumb: `p/${key}/t`,
    })
    expect(mediaKeys("avatar", key).thumb).toBe(`a/${key}/t`)
    expect(mediaUrl("avatar", key, "f")).toBe(`/media/a/${key}/f`)
    expect(MEDIA_PATH.test(mediaKeys("photo", key).full)).toBe(true)
    expect(MEDIA_PATH.test(`p/../${key}/f`)).toBe(false)
    expect(MEDIA_PATH.test(`x/${key}/f`)).toBe(false)
    expect(MEDIA_PATH.test(`p/${key}/f.webp`)).toBe(false)
  })
})
