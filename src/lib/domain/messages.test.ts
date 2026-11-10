import { describe, expect, it } from "vite-plus/test"
import {
  checkMessage,
  type ConversationState,
  isUnread,
  MESSAGE_MAX,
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
