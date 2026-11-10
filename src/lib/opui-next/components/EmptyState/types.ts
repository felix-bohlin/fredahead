export type Props = {
  /** The short message, e.g. "No photos yet". */
  title: string
  /** One line on what to do about it. */
  description?: string
  /** Element for the title: a paragraph by default, or a heading level. */
  titleAs?: "p" | "h2" | "h3" | "h4"
  /** Smaller padding, e.g. inside a card. */
  dense?: boolean
}
