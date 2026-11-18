/** Popover, backported from felix-bohlin/ui#445 (the same props). */
export type Props = {
  align?: "start" | "end"
  /** Closes on navigation. OPUI's close-on-navigate (rc.5) only knows Menu and Drawer, so Fredahead's AppShell closes it. */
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
