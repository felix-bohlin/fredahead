import { describe, expect, it } from "vite-plus/test"
import { safeBack } from "./redirects.ts"

describe("safeBack", () => {
  it.each([
    ["/", "/"],
    ["/u/anna?tab=wall#s-12", "/u/anna?tab=wall#s-12"],
  ])("keeps same-origin path %s", (input, expected) => {
    expect(safeBack(input)).toBe(expected)
  })

  it.each([
    [undefined],
    [null],
    [42],
    [""],
    ["https://evil.example"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["javascript:alert(1)"],
    ["/ok\nSet-Cookie: x"],
  ])("falls back for %j", (input) => {
    expect(safeBack(input)).toBe("/")
  })
})
