import { describe, expect, it } from "vite-plus/test"
import { describedBy } from "./field.ts"

describe("describedBy", () => {
  it("lists the shown parts in OPUI's reading order", () => {
    expect(
      describedBy("x", { "end-text": true, end: true, "start-text": "hint" }),
    ).toBe("x-start-text x-end x-end-text")
  })

  it("leaves out parts that aren't shown, and the attribute when none are", () => {
    expect(
      describedBy("x", { "end-text": undefined, bottom: "" }),
    ).toBeUndefined()
    expect(describedBy("x", { "end-text": null, bottom: "Wrong" })).toBe(
      "x-bottom",
    )
  })
})
