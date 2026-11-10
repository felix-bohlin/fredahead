import type * as Base from "./types"
import type { HTMLAttributes } from "svelte/elements"

export type Props = Base.Props &
  Omit<HTMLAttributes<HTMLDivElement>, "onselect"> & {
    /** Files picked or dropped (filtered by `accept`). */
    onselect?: (files: File[]) => void
    /** The remove button of an item that isn't uploading. */
    onremove?: (id: string) => void
  }
