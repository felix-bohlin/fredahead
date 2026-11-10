export type Props = {
  /**
   * The short message, e.g. "No photos yet". (Not `title`: that's a native
   * attribute, and a tooltip on the wrapper isn't what anyone means.)
   */
  label: string
  /** One line on what to do about it. */
  description?: string
  /** Element for the label: a paragraph by default, or a heading level. */
  labelAs?: "p" | "h2" | "h3" | "h4"
  /** Smaller padding, e.g. inside a card. */
  dense?: boolean
}
