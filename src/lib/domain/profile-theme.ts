/**
 * Profile theming: each member can dress up their own profile page with a
 * color, light or dark, a heading font and a "vibe". Everything is from
 * fixed lists or a strict #rrggbb color, because the values end up in a
 * style attribute: nothing a member types reaches the CSS as-is.
 */

export const THEME_FONTS = {
  fredoka: {
    label: "Fredoka",
    stack: '"Fredoka Variable", "Trebuchet MS", system-ui, sans-serif',
  },
  nunito: {
    label: "Nunito",
    stack: '"Nunito Variable", Verdana, system-ui, sans-serif',
  },
  playfair: {
    label: "Playfair Display",
    stack: '"Playfair Display Variable", Georgia, serif',
  },
  pacifico: { label: "Pacifico", stack: '"Pacifico", cursive' },
  comic: {
    label: "Comic Neue",
    stack: '"Comic Neue", "Comic Sans MS", cursive',
  },
  pixel: {
    label: "Press Start 2P",
    stack: '"Press Start 2P", ui-monospace, monospace',
  },
} as const
export type ThemeFont = keyof typeof THEME_FONTS

export const THEME_SCHEMES = ["auto", "light", "dark"] as const
export type ThemeScheme = (typeof THEME_SCHEMES)[number]

export const THEME_VIBES = ["soft", "brutalist", "glossy", "portal"] as const
export type ThemeVibe = (typeof THEME_VIBES)[number]

/** Ready-made colors to pick from (any #rrggbb works too). */
export const THEME_SWATCHES = [
  "#f43d99", // the site's hot pink
  "#f0782b",
  "#b04fd6",
  "#4f6ef7",
  "#1ba6b8",
  "#2f9e44",
  "#e8b100",
  "#d63a2f",
] as const

export interface ProfileTheme {
  source: string
  scheme: ThemeScheme
  font: ThemeFont
  vibe: ThemeVibe
}

export const DEFAULT_THEME: ProfileTheme = {
  source: THEME_SWATCHES[0],
  scheme: "auto",
  font: "fredoka",
  vibe: "brutalist",
}

const HEX = /^#[0-9a-f]{6}$/

/** A theme from a form (or stored JSON); null when anything is off. */
export function parseTheme(input: {
  source?: unknown
  scheme?: unknown
  font?: unknown
  vibe?: unknown
}): ProfileTheme | null {
  const source =
    typeof input.source === "string" ? input.source.trim().toLowerCase() : ""
  if (!HEX.test(source)) return null
  if (!THEME_SCHEMES.includes(input.scheme as ThemeScheme)) return null
  if (typeof input.font !== "string" || !Object.hasOwn(THEME_FONTS, input.font))
    return null
  if (!THEME_VIBES.includes(input.vibe as ThemeVibe)) return null
  return {
    source,
    scheme: input.scheme as ThemeScheme,
    font: input.font as ThemeFont,
    vibe: input.vibe as ThemeVibe,
  }
}

/** Stored themes are checked again on the way out (old or hand-edited rows). */
export function storedTheme(value: unknown): ProfileTheme | null {
  return value && typeof value === "object" ? parseTheme(value) : null
}

export function isDefault(theme: ProfileTheme): boolean {
  return (
    theme.source === DEFAULT_THEME.source &&
    theme.scheme === DEFAULT_THEME.scheme &&
    theme.font === DEFAULT_THEME.font &&
    theme.vibe === DEFAULT_THEME.vibe
  )
}

/** The classes and inline custom properties for the themed profile scope. */
export function themeScope(theme: ProfileTheme | null) {
  if (!theme) return null
  return {
    class: [
      "ui-scope",
      `fh-vibe-${theme.vibe}`,
      // Some fonts need their own heading sizes (the pixel font is very wide).
      `fh-font-${theme.font}`,
      theme.scheme === "auto" ? null : `ui-${theme.scheme}`,
    ]
      .filter(Boolean)
      .join(" "),
    style: `--ui-palette-source: ${theme.source}; --ui-font-family-heading: ${THEME_FONTS[theme.font].stack}`,
  }
}
