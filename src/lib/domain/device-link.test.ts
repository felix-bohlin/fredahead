import { describe, expect, it } from "vite-plus/test"
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  deviceLinkStatus,
  formatCode,
  newCode,
  normalizeCode,
} from "./device-link.ts"

describe("codes", () => {
  it("are six characters from an alphabet without lookalikes", () => {
    for (const ambiguous of "01ILOUV")
      expect(CODE_ALPHABET).not.toContain(ambiguous)
    const code = newCode()
    expect(code).toHaveLength(CODE_LENGTH)
    for (const char of code) expect(CODE_ALPHABET).toContain(char)
  })

  it("cover the whole alphabet", () => {
    expect(newCode(() => 0)).toBe("222222")
    expect(newCode(() => 0.9999)).toBe("ZZZZZZ")
  })

  it("format with a dash and normalize back", () => {
    expect(formatCode("K7P3QX")).toBe("K7P-3QX")
    expect(normalizeCode("k7p-3qx")).toBe("K7P3QX")
    expect(normalizeCode(" K7P 3QX ")).toBe("K7P3QX")
  })

  it.each(["", "K7P3Q", "K7P3QXX", "K7P3Q0", "K7P3QI", "K7P3Q!"])(
    "reject %j",
    (input) => {
      expect(normalizeCode(input)).toBe(null)
    },
  )
})

describe("deviceLinkStatus", () => {
  const now = 1_000_000
  it("expires pending and approved links", () => {
    expect(
      deviceLinkStatus({ status: "pending", expiresAt: now + 1 }, now),
    ).toBe("pending")
    expect(deviceLinkStatus({ status: "pending", expiresAt: now }, now)).toBe(
      "expired",
    )
    expect(
      deviceLinkStatus({ status: "approved", expiresAt: now + 1 }, now),
    ).toBe("approved")
    expect(
      deviceLinkStatus({ status: "approved", expiresAt: now - 1 }, now),
    ).toBe("expired")
  })

  it("keeps final states", () => {
    expect(
      deviceLinkStatus({ status: "denied", expiresAt: now + 1 }, now),
    ).toBe("denied")
    expect(
      deviceLinkStatus({ status: "consumed", expiresAt: now - 1 }, now),
    ).toBe("consumed")
  })
})
