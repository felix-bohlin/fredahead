import { describe, expect, it } from "vite-plus/test"
import {
  cleanStatus,
  type FriendAction,
  friendPair,
  friendTransition,
  type Relation,
  relationOf,
  STATUS_MAX,
} from "./friends.ts"

describe("friends", () => {
  it("stores pairs low id first", () => {
    expect(friendPair(9, 3)).toEqual({ userLow: 3, userHigh: 9 })
    expect(friendPair(3, 9)).toEqual({ userLow: 3, userHigh: 9 })
  })

  it("works out the relation, friendship first", () => {
    const base = {
      viewerId: 1,
      otherId: 2,
      friends: false,
      sent: false,
      received: false,
    }
    expect(relationOf({ ...base, otherId: 1 })).toBe("self")
    expect(relationOf({ ...base, friends: true, sent: true })).toBe("friends")
    expect(relationOf({ ...base, received: true, sent: true })).toBe(
      "request_received",
    )
    expect(relationOf({ ...base, sent: true })).toBe("request_sent")
    expect(relationOf(base)).toBe("none")
  })

  it("only allows actions that make sense from each relation", () => {
    const table: [
      Relation,
      FriendAction,
      ReturnType<typeof friendTransition>,
    ][] = [
      ["none", "request", "create_request"],
      ["request_received", "request", "befriend"],
      ["request_sent", "request", null],
      ["friends", "request", null],
      ["self", "request", null],
      ["request_received", "accept", "befriend"],
      ["none", "accept", null],
      ["request_received", "decline", "delete_request"],
      ["request_sent", "decline", null],
      ["request_sent", "cancel", "delete_request"],
      ["request_received", "cancel", null],
      ["friends", "unfriend", "delete_friendship"],
      ["none", "unfriend", null],
    ]
    for (const [relation, action, expected] of table)
      expect([relation, action, friendTransition(relation, action)]).toEqual([
        relation,
        action,
        expected,
      ])
  })
})

describe("status line", () => {
  it("is one line, trimmed, and at most 80 characters", () => {
    expect(cleanStatus("  Lyssnar på\n Kent  ")).toBe("Lyssnar på Kent")
    expect(cleanStatus("   ")).toBeNull()
    expect(cleanStatus("x".repeat(STATUS_MAX))).toBe("x".repeat(STATUS_MAX))
    expect(cleanStatus("x".repeat(STATUS_MAX + 1))).toBe(false)
    expect(cleanStatus("🎂".repeat(STATUS_MAX))).toBe("🎂".repeat(STATUS_MAX))
  })
})
