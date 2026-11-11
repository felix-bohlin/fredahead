/**
 * Bits the chat view, its dialogs and the header's messages popover share:
 * how a conversation shows in a list, Enter-to-send, and the new-chat dialog.
 */
import { m } from "#lib/paraglide/messages.js"
import type { Conversation } from "#lib/server/services/inbox.ts"

export const keyOf = (item: Conversation) =>
  item.type === "pm" ? `pm-${item.other.username}` : `group-${item.id}`
export const hrefOf = (item: Conversation) =>
  item.type === "pm" ? `/messages/${item.other.username}` : `/groups/${item.id}`
export const nameOf = (item: Conversation) =>
  item.type === "pm" ? item.other.displayName : item.name

export const excerpt = (text: string, max = 60) =>
  text.length > max ? `${text.slice(0, max - 3).trimEnd()}…` : text

/** "Du: Hej!", "Anna: Hej!" (groups), or "Hej!". */
export function lastLine(item: Conversation) {
  if (item.type === "group" && item.lastBody === null)
    return m.group_no_messages()
  const who = item.lastFromMe
    ? `${m.messages_you()} `
    : item.type === "group" && item.lastSenderName
      ? `${item.lastSenderName}: `
      : ""
  return who + excerpt(item.lastBody ?? "")
}

/**
 * On a chat box: Enter sends, Shift+Enter is a new line. Leaves Enter alone
 * when something else took it (picking an @mention) or mid-composition.
 */
export function enterSends(event: KeyboardEvent) {
  if (
    event.key !== "Enter" ||
    event.shiftKey ||
    event.isComposing ||
    event.defaultPrevented
  )
    return
  event.preventDefault()
  ;(event.currentTarget as HTMLElement).closest("form")?.requestSubmit()
}

export const NEW_CHAT_ID = "fh-new-chat"

/** The new-chat dialog: pick a person, or start a group (maybe with someone ticked). */
class NewChat {
  mode = $state<"person" | "group">("person")
  preset = $state<number[]>([])
  /** Bumps on every open, so the group form starts fresh. */
  round = $state(0)

  prepare(mode: "person" | "group", preset: number[] = []) {
    this.mode = mode
    this.preset = preset
    this.round += 1
  }

  open(mode: "person" | "group", preset: number[] = []) {
    this.prepare(mode, preset)
    const dialog = document.getElementById(NEW_CHAT_ID)
    if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal()
  }
}

export const newChat = new NewChat()
