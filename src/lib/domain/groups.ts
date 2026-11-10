/**
 * Group chats: three or more people (with one other person, it's a private
 * message). Any member can add people or rename the group; anyone can leave,
 * and the group is gone when the last member leaves. Each member's read
 * pointer is on their membership row, so "unread" and "seen by" need no
 * per-message rows.
 */
import { cleanBody } from "./text.ts"

export const GROUP_NAME_MAX = 40
/** Besides the creator: with only one other person, use a private message. */
export const GROUP_MIN_OTHERS = 2
export const GROUP_MAX_MEMBERS = 30

export type GroupProblem = "bad_name" | "too_few" | "too_many"

/** One line, trimmed, at most GROUP_NAME_MAX characters. */
export function checkGroupName(
  raw: string,
): { ok: true; name: string } | { ok: false; problem: "bad_name" } {
  const name = cleanBody(raw.replace(/\s+/g, " "), GROUP_NAME_MAX)
  return name ? { ok: true, name } : { ok: false, problem: "bad_name" }
}

/** Member ids from a form: positive integers, each once, never the creator. */
export function parseMemberIds(values: unknown[], creatorId: number): number[] {
  const ids = new Set<number>()
  for (const value of values) {
    const id = Number(value)
    if (Number.isSafeInteger(id) && id > 0 && id !== creatorId) ids.add(id)
  }
  return [...ids]
}

export function checkNewGroup(input: {
  name: string
  memberIds: number[]
}): { ok: true; name: string } | { ok: false; problem: GroupProblem } {
  const name = checkGroupName(input.name)
  if (!name.ok) return name
  if (input.memberIds.length < GROUP_MIN_OTHERS)
    return { ok: false, problem: "too_few" }
  if (input.memberIds.length + 1 > GROUP_MAX_MEMBERS)
    return { ok: false, problem: "too_many" }
  return name
}

/** Room for this many more people. */
export function roomLeft(memberCount: number): number {
  return Math.max(0, GROUP_MAX_MEMBERS - memberCount)
}

export interface GroupState {
  lastMessageId: number | null
  lastSenderId: number | null
}

/** Is there something from someone else this member hasn't seen? */
export function isGroupUnread(
  group: GroupState,
  me: number,
  lastReadId: number,
): boolean {
  return (
    group.lastMessageId !== null &&
    group.lastSenderId !== me &&
    group.lastMessageId > lastReadId
  )
}

/** The other members who have seen a message (read up to it or past it). */
export function seenBy<T extends { userId: number; lastReadId: number }>(
  members: T[],
  me: number,
  messageId: number,
): T[] {
  return members.filter(
    (member) => member.userId !== me && member.lastReadId >= messageId,
  )
}
