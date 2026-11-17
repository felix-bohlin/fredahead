export type ReactionItem = {
  /** Submitted as the button's value (e.g. "cake:add" or "cake:remove"). */
  value: string
  /** The emoji; also the item's key, so it must be unique. */
  glyph: string
  /** Accessible name, e.g. "Tårta, 3". */
  label: string
  count: number
  pressed: boolean
}

export type ReactionChoice = {
  value: string
  glyph: string
  label: string
}

export type Props = {
  /** The form's id; the picker Menu is `${id}-picker`. */
  id: string
  action?: string
  items: ReactionItem[]
  /** Everything the picker offers. */
  choices: ReactionChoice[]
  /** Accessible name of the group of reactions, e.g. "Reactions". */
  label: string
  /** Name and label of the button that opens the picker. */
  addLabel: string
  /** Name of the submitted field. Default "reaction". */
  name?: string
  /** Text for the polite live region, set after a change. */
  status?: string
  /**
   * The glyph of the one-tap reaction, such as "👍". Its pill is always
   * first, dashed and without a count while nobody has used it, so liking
   * takes one tap. Its choice in `choices` gives the pill's value and label.
   */
  quick?: string
}
