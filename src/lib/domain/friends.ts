/**
 * Friends are mutual and mostly for fun (counts, "now friends" events, the
 * best-friend game); they don't gate any content. Pairs are stored low id
 * first, requests by direction.
 */

export type Relation =
  | "self"
  | "friends"
  | "request_sent"
  | "request_received"
  | "none"

export function friendPair(a: number, b: number) {
  return a < b ? { userLow: a, userHigh: b } : { userLow: b, userHigh: a }
}

export function relationOf(input: {
  viewerId: number
  otherId: number
  friends: boolean
  sent: boolean
  received: boolean
}): Relation {
  if (input.viewerId === input.otherId) return "self"
  if (input.friends) return "friends"
  if (input.received) return "request_received"
  if (input.sent) return "request_sent"
  return "none"
}

export type FriendAction =
  | "request"
  | "accept"
  | "decline"
  | "cancel"
  | "unfriend"

/**
 * What an action does from a relation. Asking someone who already asked
 * you is the same as accepting; anything else out of order is a no-op.
 */
export function friendTransition(
  relation: Relation,
  action: FriendAction,
):
  | "create_request"
  | "befriend"
  | "delete_request"
  | "delete_friendship"
  | null {
  switch (action) {
    case "request":
      if (relation === "none") return "create_request"
      if (relation === "request_received") return "befriend"
      return null
    case "accept":
      return relation === "request_received" ? "befriend" : null
    case "decline":
      return relation === "request_received" ? "delete_request" : null
    case "cancel":
      return relation === "request_sent" ? "delete_request" : null
    case "unfriend":
      return relation === "friends" ? "delete_friendship" : null
  }
}

export const STATUS_MAX = 80

/** A status line: one line, at most 80 characters; empty clears it. */
export function cleanStatus(raw: string): string | null | false {
  const text = raw.replace(/\s+/g, " ").trim()
  if (!text) return null
  return [...text].length > STATUS_MAX ? false : text
}
