import { describe, expect, it } from "vite-plus/test"
import {
  checkMessage,
  type ConversationState,
  isTyping,
  isUnread,
  MESSAGE_MAX,
  otherTypingUntil,
  isFreshKnuff,
  KNUFF_FRESH_MS,
  knuffsOf,
  readPointerOf,
  seenByOther,
} from "./messages.ts"

const conversation = (
  over: Partial<ConversationState> = {},
): ConversationState => ({
  userLow: 1,
  userHigh: 2,
  lastMessageId: 100,
  lastSenderId: 1,
  lowLastReadId: 100,
  highLastReadId: 50,
  ...over,
})

describe("read pointers", () => {
  it("knows each side's pointer", () => {
    expect(readPointerOf(conversation(), 1)).toBe(100)
    expect(readPointerOf(conversation(), 2)).toBe(50)
  })

  it("is unread only for the receiver, until they read past it", () => {
    expect(isUnread(conversation(), 2)).toBe(true)
    expect(isUnread(conversation(), 1)).toBe(false)
    expect(isUnread(conversation({ highLastReadId: 100 }), 2)).toBe(false)
    expect(
      isUnread(conversation({ lastMessageId: null, lastSenderId: null }), 2),
    ).toBe(false)
  })

  it("marks my messages seen once the other read up to them", () => {
    expect(seenByOther(conversation(), 1, 40)).toBe(true)
    expect(seenByOther(conversation(), 1, 100)).toBe(false)
    expect(seenByOther(conversation({ highLastReadId: 100 }), 1, 100)).toBe(
      true,
    )
  })
})

describe("checkMessage", () => {
  it("cleans the body and limits its length", () => {
    expect(checkMessage("  Hej!\r\n ")).toEqual({ ok: true, body: "Hej!" })
    expect(checkMessage(" ")).toEqual({ ok: false, problem: "empty" })
    expect(checkMessage("x".repeat(MESSAGE_MAX + 1))).toEqual({
      ok: false,
      problem: "too_long",
    })
  })
})

describe("typing", () => {
  const typing = {
    ...conversation(),
    lowTypingUntil: 5_000,
    highTypingUntil: 0,
  }

  it("reads the other side's typing time", () => {
    expect(otherTypingUntil(typing, 2)).toBe(5_000)
    expect(otherTypingUntil(typing, 1)).toBe(0)
  })

  it("is typing only until the time has passed", () => {
    expect(isTyping(5_000, 4_999)).toBe(true)
    expect(isTyping(5_000, 5_000)).toBe(false)
    expect(isTyping(0, 1)).toBe(false)
  })
})

describe("Knuff", () => {
  it("tells each side's apart", () => {
    const conversation = { userLow: 1, lowKnuffAt: 100, highKnuffAt: 200 }
    expect(knuffsOf(conversation, 1)).toEqual({ mine: 100, theirs: 200 })
    expect(knuffsOf(conversation, 2)).toEqual({ mine: 200, theirs: 100 })
  })

  it("only shakes while fresh", () => {
    expect(isFreshKnuff(0, 5)).toBe(false)
    expect(isFreshKnuff(1_000, 1_000 + KNUFF_FRESH_MS - 1)).toBe(true)
    expect(isFreshKnuff(1_000, 1_000 + KNUFF_FRESH_MS)).toBe(false)
  })
})
