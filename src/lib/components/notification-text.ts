/**
 * How a notification reads and where it leads, shared by the notifications
 * page and the bell's popover.
 */
import { slot } from "#lib/components/Sentence.svelte"
import { REACTIONS } from "#lib/domain/reactions.ts"
import { m } from "#lib/paraglide/messages.js"
import type { listNotifications } from "#lib/server/services/notifications.ts"

export type NotificationItem = Awaited<
  ReturnType<typeof listNotifications>
>["items"][number]

function glyph(item: NotificationItem) {
  const id = (item.data as { emoji?: string } | null)?.emoji
  return REACTIONS.find((reaction) => reaction.id === id)?.glyph ?? "👍"
}

const shoutOf = (item: NotificationItem) =>
  (item.data as { shoutId?: number } | null)?.shoutId

export function actorName(item: NotificationItem) {
  return item.actorStatus === "deleted" || !item.actorName
    ? m.former_member()
    : item.actorName
}

/** The sentence, with an `actor` slot for Sentence to fill. */
export function notificationText(item: NotificationItem): string {
  const actor = slot("actor")
  const message =
    item.subjectKind === "message" || item.subjectKind === "group_message"
  const on =
    item.subjectKind === "photo"
      ? "photo"
      : item.subjectKind === "comment"
        ? "comment"
        : item.onWall
          ? "wall"
          : "post"
  switch (item.kind) {
    case "wall_post":
      return m.notif_wall_post({ actor })
    case "reaction":
      if (message)
        return m.notif_reaction_message({ actor, emoji: glyph(item) })
      return {
        post: m.notif_reaction_post,
        wall: m.notif_reaction_wall,
        photo: m.notif_reaction_photo,
        comment: m.notif_reaction_comment,
      }[on]({ actor, emoji: glyph(item) })
    case "comment":
      return (
        on === "photo"
          ? m.notif_comment_photo
          : on === "wall"
            ? m.notif_comment_wall
            : m.notif_comment_post
      )({ actor })
    case "mention":
      if (shoutOf(item)) return m.notif_mention_shout({ actor })
      if (item.subjectKind === "group_message")
        return m.notif_mention_group({ actor })
      return (
        on === "comment"
          ? m.notif_mention_comment
          : on === "wall"
            ? m.notif_mention_wall
            : m.notif_mention_post
      )({ actor })
    case "bp_arrived":
      return m.notif_bp_arrived({ actor })
    case "poll_ended":
      return m.notif_poll_ended()
    case "joined_via_invite":
      return m.notif_joined_via_invite({ actor })
    case "friend_request":
      return m.notif_friend_request({ actor })
    case "friend_accepted":
      return m.notif_friend_accepted({ actor })
    case "bf_request":
      return m.notif_bf_request({ actor })
    case "bf_accepted":
      return m.notif_bf_accepted({ actor })
    case "bf_dropped":
      return m.notif_bf_dropped({ actor })
    case "new_login":
      return m.notif_new_login()
    case "invite_request":
      return m.notif_invite_request({ actor })
    case "invites_granted":
      return m.notif_invites_granted({
        count: Number((item.data as { count?: number } | null)?.count ?? 0),
      })
    case "group_added":
      return m.notif_group_added({
        actor,
        name: String((item.data as { name?: string } | null)?.name ?? ""),
      })
    default:
      return m.notif_unknown()
  }
}

const ABOUT_SOMEONE = [
  "joined_via_invite",
  "bp_arrived",
  "friend_request",
  "friend_accepted",
  "bf_request",
  "bf_accepted",
  "bf_dropped",
]

export function notificationHref(item: NotificationItem) {
  if (item.kind === "new_login") return "/settings/security"
  if (item.kind === "invite_request") return "/admin/invites"
  if (item.kind === "invites_granted") return "/invites"
  const shout = shoutOf(item)
  if (shout) return `/shouts#shout-${shout}`
  if (ABOUT_SOMEONE.includes(item.kind)) return `/u/${item.actorUsername}`
  return item.subjectId ? `/s/${item.subjectId}` : "/"
}

/** "· 4 reactions in all" for a grouped notification, else "". */
export function notificationExtra(item: NotificationItem) {
  if (item.count < 2) return ""
  if (item.kind === "reaction")
    return m.notif_reactions_total({ count: item.count })
  if (item.kind === "comment")
    return m.notif_comments_total({ count: item.count })
  return ""
}
