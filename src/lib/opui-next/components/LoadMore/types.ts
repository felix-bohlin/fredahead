export type Props = {
  /** The next page (works as a plain link without JavaScript). */
  href: string
  label: string
  /** Shown (and announced) while the next page loads. */
  loadingLabel?: string
  /** Announced after a page was added, e.g. "16 more posts". */
  status?: string
}
