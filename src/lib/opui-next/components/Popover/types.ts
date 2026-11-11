/** Popover, backported from felix-bohlin/ui#445 (the same props). */
export type Props = {
  align?: "start" | "end"
  /** Closes on navigation. rc.3's close-on-navigate element only knows Menu, so Fredahead's AppShell closes it. */
  closeOnNavigate?: boolean
  id: string
  popover?: "auto" | "manual"
  side?: "block-end" | "block-start" | "inline-end" | "inline-start"
}

export type PopoverFooterProps = {
  align?: "start" | "end"
}

export type PopoverHeaderProps = {
  closeLabel?: string
}

export type Context = {
  id?: string
  titleId?: string
}
