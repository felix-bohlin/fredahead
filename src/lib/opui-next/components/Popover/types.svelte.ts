import type * as Base from "./types"
import type { Snippet } from "svelte"
import type { SvelteHTMLElements } from "svelte/elements"

export type Props = Base.Props &
  Omit<SvelteHTMLElements["div"], "id" | "popover">

export type PopoverContentProps = SvelteHTMLElements["div"]

export type PopoverFooterProps = Base.PopoverFooterProps &
  SvelteHTMLElements["div"]

export type PopoverHeaderProps = Base.PopoverHeaderProps & {
  closeIcon?: Snippet
} & SvelteHTMLElements["div"]

export type PopoverTitleProps = SvelteHTMLElements["h2"]
