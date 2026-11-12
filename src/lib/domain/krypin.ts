/**
 * "Fixa ditt krypin!": a new member's first steps, worked out from what
 * they've already done, so the card on the home page only asks for the rest.
 * Pure; the home page's load gathers the facts.
 */

/** New members see the card for this long, unless they finish or hide it. */
export const KRYPIN_DAYS = 30
export const KRYPIN_FRIENDS = 3

export type KrypinStep =
  | "avatar"
  | "presentation"
  | "friends"
  | "wall"
  | "install"
  | "push"

export interface KrypinFacts {
  createdAt: number
  hasAvatar: boolean
  hasPresentation: boolean
  friends: number
  wallPostsWritten: number
  /** A push subscription on any device. */
  hasPush: boolean
}

export interface KrypinState {
  /** In order; `install` is only judged in the browser (is it the installed app?). */
  steps: { step: KrypinStep; done: boolean }[]
  done: number
  total: number
}

export function krypin(facts: KrypinFacts): KrypinState {
  const steps: KrypinState["steps"] = [
    { step: "avatar", done: facts.hasAvatar },
    { step: "presentation", done: facts.hasPresentation },
    { step: "friends", done: facts.friends >= KRYPIN_FRIENDS },
    { step: "wall", done: facts.wallPostsWritten > 0 },
    { step: "install", done: false },
    { step: "push", done: facts.hasPush },
  ]
  const done = steps.filter((one) => one.done).length
  return { steps, done, total: steps.length }
}

/**
 * Whether to show the card: for new members who haven't hidden it, until
 * everything the server can see is done (installing is the browser's call).
 */
export function showKrypin(
  facts: KrypinFacts,
  now: number,
  hidden: boolean,
): boolean {
  if (hidden) return false
  if (now - facts.createdAt > KRYPIN_DAYS * 24 * 60 * 60 * 1000) return false
  return krypin(facts).steps.some((one) => !one.done && one.step !== "install")
}
