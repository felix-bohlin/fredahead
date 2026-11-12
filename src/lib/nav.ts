import type { IconName } from "#lib/components/Icon.svelte"
import { m } from "#lib/paraglide/messages.js"

export interface NavItem {
  href: string
  label: () => string
  icon: IconName
  adminOnly?: boolean
  /** Shows an unread count. */
  unreadBadge?: "notifications" | "messages"
}

/** The app's main navigation. Grows as features land (members, messages…). */
export const NAV: NavItem[] = [
  { href: "/", label: m.nav_home, icon: "home" },
  {
    href: "/notifications",
    label: m.nav_notifications,
    icon: "bell",
    unreadBadge: "notifications",
  },
  {
    href: "/messages",
    label: m.nav_messages,
    icon: "chat",
    unreadBadge: "messages",
  },
  { href: "/members", label: m.nav_members, icon: "people" },
  { href: "/leaderboard", label: m.nav_leaderboard, icon: "trophy" },
  { href: "/invites", label: m.nav_invites, icon: "invite" },
  { href: "/admin", label: m.nav_admin, icon: "shield", adminOnly: true },
]

export function isCurrent(itemHref: string, pathname: string): boolean {
  return itemHref === "/"
    ? pathname === "/"
    : pathname === itemHref || pathname.startsWith(`${itemHref}/`)
}

/**
 * The bottom tab bar on phones and tablets (wherever the sidebar isn't): the
 * places people go most, in thumb reach. The middle one, "post", is a big
 * round button rather than a place. Everything else lives in the "Du" sheet.
 */
export interface TabItem {
  href: string
  label: () => string
  icon: IconName
  unreadBadge?: "notifications" | "messages"
  /** A round raised button with the label only for screen readers. */
  action?: boolean
}

export const TABS: TabItem[] = [
  { href: "/", label: m.nav_home, icon: "home" },
  { href: "/members", label: m.nav_members, icon: "people" },
  { href: "/#fh-compose", label: m.nav_tab_post, icon: "add", action: true },
  {
    href: "/messages",
    label: m.nav_tab_messages,
    icon: "chat",
    unreadBadge: "messages",
  },
  {
    href: "/notifications",
    label: m.nav_notifications,
    icon: "bell",
    unreadBadge: "notifications",
  },
]
