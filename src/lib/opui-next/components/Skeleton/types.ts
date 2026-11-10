export type Props = {
  /** text: lines of text; circle: an avatar; rect: an image or block. */
  shape?: "text" | "circle" | "rect"
  /** Lines for shape="text" (the last one is shorter). */
  lines?: number
}
