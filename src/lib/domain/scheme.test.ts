import { describe, expect, it } from "vite-plus/test"
import { nextScheme, parseScheme, schemeClass } from "./scheme.ts"

describe("scheme", () => {
  it("accepts only light and dark", () => {
    expect(parseScheme("light")).toBe("light")
    expect(parseScheme("dark")).toBe("dark")
    expect(parseScheme("auto")).toBeNull()
    expect(parseScheme(undefined)).toBeNull()
    expect(parseScheme("ui-dark")).toBeNull()
  })

  it("maps to OPUI's scheme classes, or none to follow the device", () => {
    expect(schemeClass("dark")).toBe("ui-dark")
    expect(schemeClass("light")).toBe("ui-light")
    expect(schemeClass(null)).toBe("")
  })

  it("toggles to the other one", () => {
    expect(nextScheme("light")).toBe("dark")
    expect(nextScheme("dark")).toBe("light")
  })
})
