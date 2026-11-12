import { describe, expect, it } from "vite-plus/test"
import {
  HEADER_COLORS,
  parseSiteStyle,
  SITE_STYLES,
  siteStyleClass,
} from "./site-style.ts"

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

  it("every style has a plain header color for both schemes", () => {
    for (const style of SITE_STYLES) {
      expect(HEADER_COLORS[style].light).toMatch(/^#[0-9a-f]{6}$/)
      expect(HEADER_COLORS[style].dark).toMatch(/^#[0-9a-f]{6}$/)
    }
  })
})
