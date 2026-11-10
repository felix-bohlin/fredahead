import type * as Base from "./types"
import type { Snippet } from "svelte"
import type { HTMLFormAttributes } from "svelte/elements"

export type Props = Base.Props &
  Omit<HTMLFormAttributes, "id" | "action"> & {
    /** Extra form content, e.g. hidden inputs. */
    children?: Snippet
  }
