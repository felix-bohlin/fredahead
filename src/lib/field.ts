/**
 * The `aria-describedby` of the control in an OPUI `Field`. The Field gives
 * each part it renders an id from its `for` (`x-end-text` for `for="x"`), and
 * the page points the control at the parts it shows, in this order. Pass a
 * part with a truthy value when the field renders it; with none, there's
 * nothing to point at and the attribute is left out.
 */
const PARTS = [
  "start-text",
  "top",
  "start",
  "end",
  "bottom",
  "end-text",
] as const

export type FieldPart = (typeof PARTS)[number]

export function describedBy(
  id: string,
  parts: Partial<Record<FieldPart, unknown>>,
): string | undefined {
  const ids = PARTS.filter((part) => parts[part]).map((part) => `${id}-${part}`)
  return ids.length ? ids.join(" ") : undefined
}
