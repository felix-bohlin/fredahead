import { describe, expect, it } from "vite-plus/test"
import {
  fromBase64Url,
  isWellFormedToken,
  randomToken,
  sha256Hex,
  toBase64Url,
} from "./tokens.ts"

describe("tokens", () => {
  it("makes url-safe, unique, well-formed tokens", () => {
    const a = randomToken()
    const b = randomToken()
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(isWellFormedToken(a)).toBe(true)
  })

  it("round-trips base64url", () => {
    const bytes = new Uint8Array([0, 1, 250, 251, 252, 253, 254, 255])
    expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes)
  })

  it("hashes with SHA-256", async () => {
    expect(await sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    )
  })

  it.each([
    undefined,
    "",
    "short",
    "a".repeat(129),
    "has space".repeat(5),
    "x/y".repeat(15),
  ])("rejects malformed token %j", (value) => {
    expect(isWellFormedToken(value)).toBe(false)
  })
})
