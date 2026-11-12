/**
 * One-to-one private messages. A conversation per pair (low id first) keeps
 * each side's read pointer, so "unread" and "seen" need no per-message rows.
 */
import { cleanBody } from "./text.ts"

export const MESSAGE_MAX = 2000
export const THREAD_PAGE = 50
/** While a thread is open, it refreshes this often (the pulse is slower). */
export const THREAD_POLL_MS = 6_000

/**
 * Typing indicators ride on that refresh (no live connection on the free
 * plan). While someone types, their browser says so at most every
 * TYPING_PING_MS, and each ping holds for TYPING_MS: long enough to bridge
 * two pings, short enough that a closed tab stops "typing" soon. Sending,
 * or emptying the field, clears it at once.
 */
export const TYPING_PING_MS = 4_000
export const TYPING_MS = 9_000

/** Still typing at `now`? */
export const isTyping = (until: number, now: number) => until > now

export interface ConversationState {
  userLow: number
  userHigh: number
  lastMessageId: number | null
  lastSenderId: number | null
  lowLastReadId: number
  highLastReadId: number
}

/** The other person's "typing until" in a conversation. */
export function otherTypingUntil(
  conversation: ConversationState & {
    lowTypingUntil: number
    highTypingUntil: number
  },
  me: number,
) {
  return me === conversation.userLow
    ? conversation.highTypingUntil
    : conversation.lowTypingUntil
}

/**
 * Knuff (MSN's nudge): shakes the other person's open chat. It rides on the
 * thread's refresh like typing, so it's felt within a refresh or two. One
 * per side per KNUFF_COOLDOWN_MS; and only while fresh, so a chat opened
 * much later doesn't shake for an old one.
 */
export const KNUFF_COOLDOWN_MS = 30_000
export const KNUFF_FRESH_MS = 60_000

/** Each side's last Knuff, from the viewer's point of view. */
export function knuffsOf(
  conversation: { userLow: number; lowKnuffAt: number; highKnuffAt: number },
  me: number,
) {
  const mineLow = me === conversation.userLow
  return {
    mine: mineLow ? conversation.lowKnuffAt : conversation.highKnuffAt,
    theirs: mineLow ? conversation.highKnuffAt : conversation.lowKnuffAt,
  }
}

/** Is their Knuff still worth a shake? */
export const isFreshKnuff = (at: number, now: number) =>
  at > 0 && now - at < KNUFF_FRESH_MS

export function readPointerOf(conversation: ConversationState, userId: number) {
  return userId === conversation.userLow
    ? conversation.lowLastReadId
    : conversation.highLastReadId
}

/** Is there something from the other person this user hasn't seen? */
export function isUnread(
  conversation: ConversationState,
  userId: number,
): boolean {
  return (
    conversation.lastMessageId !== null &&
    conversation.lastSenderId !== userId &&
    conversation.lastMessageId > readPointerOf(conversation, userId)
  )
}

/** Has the other person seen this message (one of mine)? */
export function seenByOther(
  conversation: ConversationState,
  me: number,
  messageId: number,
): boolean {
  const other =
    me === conversation.userLow ? conversation.userHigh : conversation.userLow
  return readPointerOf(conversation, other) >= messageId
}

export function checkMessage(
  body: string,
): { ok: true; body: string } | { ok: false; problem: "empty" | "too_long" } {
  const cleaned = cleanBody(body, MESSAGE_MAX)
  if (cleaned) return { ok: true, body: cleaned }
  return { ok: false, problem: body.trim() ? "too_long" : "empty" }
}
