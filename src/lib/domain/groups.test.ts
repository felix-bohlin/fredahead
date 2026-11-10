import { describe, expect, it } from "vite-plus/test"
import {
  checkGroupName,
  checkNewGroup,
  GROUP_MAX_MEMBERS,
  GROUP_NAME_MAX,
  isGroupUnread,
  parseMemberIds,
  roomLeft,
  seenBy,
} from "./groups.ts"

describe("group names", () => {
  it("are one trimmed line, not too long", () => {
    expect(checkGroupName("  Tjejmiddag   2027 ")).toEqual({
      ok: true,
      name: "Tjejmiddag 2027",
    })
    expect(checkGroupName("rad ett\nrad två")).toEqual({
      ok: true,
      name: "rad ett rad två",
    })
    expect(checkGroupName("   ")).toEqual({ ok: false, problem: "bad_name" })
    expect(checkGroupName("x".repeat(GROUP_NAME_MAX + 1)).ok).toBe(false)
  })
})

describe("new groups", () => {
  it("take member ids once, never the creator", () => {
    expect(parseMemberIds(["3", "3", "1", "x", "-2", "4.5", 7], 1)).toEqual([
      3, 7,
    ])
  })

  it("need at least two others, and fit", () => {
    expect(checkNewGroup({ name: "Kalas", memberIds: [2] })).toEqual({
      ok: false,
      problem: "too_few",
    })
    expect(checkNewGroup({ name: "Kalas", memberIds: [2, 3] })).toEqual({
      ok: true,
      name: "Kalas",
    })
    const crowd = Array.from({ length: GROUP_MAX_MEMBERS }, (_, i) => i + 2)
    expect(checkNewGroup({ name: "Alla", memberIds: crowd })).toEqual({
      ok: false,
      problem: "too_many",
    })
    expect(checkNewGroup({ name: "", memberIds: [2, 3] })).toEqual({
      ok: false,
      problem: "bad_name",
    })
    expect(roomLeft(GROUP_MAX_MEMBERS - 2)).toBe(2)
    expect(roomLeft(GROUP_MAX_MEMBERS + 1)).toBe(0)
  })
})

describe("reading a group", () => {
  it("is unread when someone else wrote after my pointer", () => {
    const group = { lastMessageId: 10, lastSenderId: 2 }
    expect(isGroupUnread(group, 1, 9)).toBe(true)
    expect(isGroupUnread(group, 1, 10)).toBe(false)
    expect(isGroupUnread(group, 2, 0)).toBe(false)
    expect(
      isGroupUnread({ lastMessageId: null, lastSenderId: null }, 1, 0),
    ).toBe(false)
  })

  it("knows who has seen a message", () => {
    const members = [
      { userId: 1, lastReadId: 10 },
      { userId: 2, lastReadId: 10 },
      { userId: 3, lastReadId: 7 },
    ]
    expect(seenBy(members, 1, 10).map((m) => m.userId)).toEqual([2])
    expect(seenBy(members, 1, 7).map((m) => m.userId)).toEqual([2, 3])
  })
})
