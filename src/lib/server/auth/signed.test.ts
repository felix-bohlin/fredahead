import { describe, expect, it } from "vite-plus/test"
import { importHmacKey, readSignedValue, signValue } from "./signed.ts"

const key = await importHmacKey(new Uint8Array(32).fill(7))
const otherKey = await importHmacKey(new Uint8Array(32).fill(8))

describe("signed values", () => {
  it("round-trips a payload until it expires", async () => {
    const value = await signValue(key, { exp: 2000, challenge: "abc" } as {
      exp: number
    })
    expect(await readSignedValue(key, value, 1000)).toEqual({
      exp: 2000,
      challenge: "abc",
    })
    expect(await readSignedValue(key, value, 2000)).toBe(null)
  })

  it("rejects a value signed with another key", async () => {
    const value = await signValue(otherKey, { exp: 2000 })
    expect(await readSignedValue(key, value, 1000)).toBe(null)
  })

  it("rejects a tampered body", async () => {
    const value = await signValue(key, { exp: 2000, purpose: "login" } as {
      exp: number
    })
    const [, mac] = value.split(".")
    const forged = Buffer.from(
      JSON.stringify({ exp: 2000, purpose: "register" }),
    ).toString("base64url")
    expect(await readSignedValue(key, `${forged}.${mac}`, 1000)).toBe(null)
  })

  it.each([undefined, "", "abc", "a.b.c", "!!!.???"])(
    "rejects garbage %j",
    async (value) => {
      expect(await readSignedValue(key, value, 1000)).toBe(null)
    },
  )
})
