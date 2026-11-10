import type * as Base from "./types"
import type { Snippet } from "svelte"
import type { HTMLAttributes } from "svelte/elements"

export type Props = Base.Props &
  HTMLAttributes<HTMLDivElement> & {
    /** An icon or emoji above the title (decorative). */
    icon?: Snippet
    /** Buttons or links below the description. */
    actions?: Snippet
  }
