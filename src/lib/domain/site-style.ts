/**
 * The whole site's look, picked by each member under Inställningar → Tema:
 * "sticker" (Klistermärke, the default: candy paper, stickers, pills) or
 * "portal" (Portalen: a 2004 community portal, teal bars on orange, square
 * boxes, small Verdana). Stored on the member, so it follows them between
 * devices; the server puts the class on <html> before the first paint.
 */
export const SITE_STYLES = ["sticker", "portal"] as const
export type SiteStyle = (typeof SITE_STYLES)[number]

export const DEFAULT_SITE_STYLE: SiteStyle = "sticker"

export function parseSiteStyle(value: unknown): SiteStyle | null {
  return SITE_STYLES.includes(value as SiteStyle) ? (value as SiteStyle) : null
}

/** The class on <html> ("" for the default, which needs none). */
export function siteStyleClass(style: SiteStyle | null | undefined): string {
  return style && style !== DEFAULT_SITE_STYLE ? `fh-style-${style}` : ""
}

/**
 * The header bar's color in each style and scheme, for `<meta name="theme-color">`
 * (the browser's own bars match the header). The meta needs a plain color,
 * so these are `--fh-header` worked out for the site's palette source:
 * Klistermärke oklch(0.72 0.2 355) / (0.62 0.2 355), Portalen
 * oklch(0.47 0.08 225) / (0.36 0.07 225). Keep them in step with theme.css
 * and portal.css.
 */
export const HEADER_COLORS: Record<SiteStyle, { light: string; dark: string }> =
  {
    sticker: { light: "#ff64ab", dark: "#db428c" },
    portal: { light: "#19647c", dark: "#004459" },
  }
