/**
 * Bits the chat view, its dialogs and the header's messages popover share:
 * how a conversation shows in a list, Enter-to-send, and the new-chat dialog.
 */
import { TYPING_MS, TYPING_PING_MS } from "#lib/domain/messages.ts"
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

/** A row's second line: "skriver…" while someone's typing, else the last message. */
export const rowLine = (item: Conversation) =>
  item.typing ? m.chat_typing_short() : lastLine(item)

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

/** "Anna skriver…", "Anna å Erik skriver…", "Flera skriver…"; null for nobody. */
export function typingText(names: string[]): string | null {
  if (!names.length) return null
  if (names.length === 1) return m.chat_typing_one({ name: names[0] })
  if (names.length === 2)
    return m.chat_typing_two({ first: names[0], second: names[1] })
  return m.chat_typing_many()
}

/**
 * Tells the others in a chat that you're typing, through the thread page's
 * `?/typing` action: on input, at most every TYPING_PING_MS while there's
 * text, and "stopped" once the field is emptied or you leave with a ping
 * still holding. Sending clears it on the server, so `sent()` only resets.
 */
export function typingPinger() {
  let last = 0
  /** This chat's page, taken at the first ping: when leaving, `location` is already the next page. */
  let action = ""

  function post(on: boolean, keepalive = false) {
    action ||= `${location.pathname}?/typing`
    const body = new FormData()
    body.set("on", on ? "1" : "0")
    void fetch(action, {
      method: "POST",
      body,
      keepalive,
      headers: { "x-sveltekit-action": "true" },
    }).catch(() => {})
  }

  return {
    oninput(event: Event) {
      const field = event.currentTarget as HTMLTextAreaElement
      const now = Date.now()
      if (field.value.trim()) {
        if (now - last < TYPING_PING_MS) return
        last = now
        post(true)
      } else if (last && now - last < TYPING_MS) {
        last = 0
        post(false)
      }
    },
    sent() {
      last = 0
    },
    /** Leaving the chat while still "typing". */
    stop() {
      if (last && Date.now() - last < TYPING_MS) post(false, true)
      last = 0
    },
  }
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
