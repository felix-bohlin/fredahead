import { describe, expect, it } from "vite-plus/test"
import { parseSiteStyle, siteStyleClass } from "./site-style.ts"

describe("site styles", () => {
  it("accept only known styles", () => {
    expect(parseSiteStyle("portal")).toBe("portal")
    expect(parseSiteStyle("sticker")).toBe("sticker")
    expect(parseSiteStyle("neon")).toBeNull()
    expect(parseSiteStyle(undefined)).toBeNull()
  })

  it("only the non-default style needs a class", () => {
    expect(siteStyleClass("portal")).toBe("fh-style-portal")
    expect(siteStyleClass("sticker")).toBe("")
    expect(siteStyleClass(null)).toBe("")
  })
})
