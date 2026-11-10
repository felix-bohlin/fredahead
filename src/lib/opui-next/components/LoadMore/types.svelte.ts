import type * as Base from "./types"
import type { HTMLAttributes } from "svelte/elements"

export type Props = Base.Props &
  HTMLAttributes<HTMLDivElement> & {
    /**
     * Load the page in place instead of following the link. While it runs,
     * the button is busy and ignores clicks.
     */
    onloadmore?: (href: string) => Promise<void>
  }
