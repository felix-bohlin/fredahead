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

/** The app's main navigation. Grows as features land (members, messages, albums…). */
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
  { href: "/albums", label: m.nav_photos, icon: "photos" },
  { href: "/invites", label: m.nav_invites, icon: "invite" },
  { href: "/admin", label: m.nav_admin, icon: "shield", adminOnly: true },
]

export function isCurrent(itemHref: string, pathname: string): boolean {
  return itemHref === "/"
    ? pathname === "/"
    : pathname === itemHref || pathname.startsWith(`${itemHref}/`)
}
