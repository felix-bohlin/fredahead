/**
 * Best friends: one each, mutual, exclusive, and only between friends.
 *
 * - A asks B (one outgoing request at a time; asking someone else replaces
 *   it). If B had already asked A, that's an accept.
 * - Accepting ends any current best friendships on both sides: each side
 *   that drops someone posts a "Friendship ended with Mudasir" card, and
 *   the dropped person gets a 💔 notification.
 * - Pairing up again with an ex is "regained". Nobody dropped and never
 *   paired before is plain "new".
 * - Either can end it alone (a solo card, no new best friend).
 */

export interface PersonState {
  id: number
  /** Their current best friend, if any (always mutual). */
  bestFriendId: number | null
}

export type BfProblem =
  | "self"
  | "not_friends"
  | "already"
  | "no_request"
  | "not_best_friends"

export interface Ending {
  /** The one who moved on. */
  dropper: number
  /** Their ex, who gets the 💔. */
  ex: number
}

export interface PairPlan {
  a: number
  b: number
  endings: Ending[]
  /** Feed: one card per ending; otherwise a "new" or "regained" row. */
  event: "endings" | "regained" | "new"
  /** Were these two best friends before? */
  regained: boolean
}

export function checkRequest(input: {
  from: PersonState
  to: PersonState
  friends: boolean
}): BfProblem | null {
  if (input.from.id === input.to.id) return "self"
  if (!input.friends) return "not_friends"
  if (input.from.bestFriendId === input.to.id) return "already"
  return null
}

/**
 * What accepting does. `a` asked, `b` accepts (or asked back). `pairedBefore`
 * says whether they're in each other's history.
 */
export function planPairing(input: {
  a: PersonState
  b: PersonState
  friends: boolean
  pairedBefore: boolean
}): { ok: true; plan: PairPlan } | { ok: false; problem: BfProblem } {
  const { a, b } = input
  const problem = checkRequest({ from: a, to: b, friends: input.friends })
  if (problem) return { ok: false, problem }
  const endings: Ending[] = []
  if (a.bestFriendId !== null && a.bestFriendId !== b.id)
    endings.push({ dropper: a.id, ex: a.bestFriendId })
  if (b.bestFriendId !== null && b.bestFriendId !== a.id)
    endings.push({ dropper: b.id, ex: b.bestFriendId })
  return {
    ok: true,
    plan: {
      a: a.id,
      b: b.id,
      endings,
      event: endings.length
        ? "endings"
        : input.pairedBefore
          ? "regained"
          : "new",
      regained: input.pairedBefore,
    },
  }
}

/** Ending it alone: only with your current best friend. */
export function planBreakup(
  me: PersonState,
  otherId: number,
): { ok: true; ending: Ending } | { ok: false; problem: BfProblem } {
  if (me.bestFriendId !== otherId)
    return { ok: false, problem: "not_best_friends" }
  return { ok: true, ending: { dropper: me.id, ex: otherId } }
}

/** The warning before asking: who would you drop? */
export function wouldDrop(me: PersonState, target: number): number | null {
  return me.bestFriendId !== null && me.bestFriendId !== target
    ? me.bestFriendId
    : null
}
