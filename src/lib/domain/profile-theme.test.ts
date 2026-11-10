import { describe, expect, it } from "vite-plus/test"
import {
  DEFAULT_THEME,
  isDefault,
  parseTheme,
  storedTheme,
  THEME_SWATCHES,
  themeScope,
} from "./profile-theme.ts"

const good = {
  source: "#4F6EF7",
  scheme: "dark",
  font: "pixel",
  vibe: "glossy",
}

describe("profile themes", () => {
  it("accept only known values and a #rrggbb color", () => {
    expect(parseTheme(good)).toEqual({
      source: "#4f6ef7",
      scheme: "dark",
      font: "pixel",
      vibe: "glossy",
    })
    for (const bad of [
      { ...good, source: "red" },
      { ...good, source: "#fff" },
      { ...good, source: "#4f6ef7; background: url(x)" },
      { ...good, scheme: "neon" },
      { ...good, font: "toString" },
      { ...good, font: "Arial" },
      { ...good, vibe: "goth" },
      {},
    ])
      expect(parseTheme(bad)).toBeNull()
  })

  it("re-check stored values", () => {
    expect(storedTheme(null)).toBeNull()
    expect(storedTheme("dark")).toBeNull()
    expect(storedTheme({ ...good, font: "evil" })).toBeNull()
    expect(storedTheme(good)?.font).toBe("pixel")
  })

  it("make the scope classes and custom properties", () => {
    expect(themeScope(null)).toBeNull()
    const scope = themeScope(parseTheme(good))!
    expect(scope.class).toBe("ui-palette fh-vibe-glossy fh-font-pixel ui-dark")
    expect(scope.style).toContain("--ui-palette-source: #4f6ef7")
    expect(scope.style).toContain('"Press Start 2P"')
    expect(themeScope(DEFAULT_THEME)!.class).toBe(
      "ui-palette fh-vibe-brutalist fh-font-fredoka",
    )
  })

  it("know the default", () => {
    expect(isDefault(DEFAULT_THEME)).toBe(true)
    expect(isDefault({ ...DEFAULT_THEME, vibe: "soft" })).toBe(false)
    expect(THEME_SWATCHES[0]).toBe(DEFAULT_THEME.source)
    for (const swatch of THEME_SWATCHES)
      expect(parseTheme({ ...good, source: swatch })).not.toBeNull()
  })
})
