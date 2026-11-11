/**
 * Polls: a timeline post with a question, 2–6 options, one vote each, an
 * optional end. You see the results once you've voted (or when it's over),
 * and a vote is final, like the old community polls.
 */
import { DAY } from "./time.ts"

export const POLL_MIN_OPTIONS = 2
export const POLL_MAX_OPTIONS = 6
export const POLL_QUESTION_MAX = 300
export const POLL_OPTION_MAX = 80

export const POLL_DURATIONS = {
  none: null,
  "1d": DAY,
  "3d": 3 * DAY,
  "7d": 7 * DAY,
} as const
export type PollDuration = keyof typeof POLL_DURATIONS

export type PollProblem =
  | "poll_question"
  | "poll_too_few"
  | "poll_too_long"
  | "poll_duplicate"
  | "poll_photos"

export function parseDuration(raw: string | null): PollDuration {
  return raw && raw in POLL_DURATIONS ? (raw as PollDuration) : "none"
}

/** Any option filled in makes the post a poll. */
export function isPollInput(options: string[]): boolean {
  return options.some((option) => option.trim() !== "")
}

export function checkPoll(input: {
  question: string
  options: string[]
  duration: PollDuration
  photoCount: number
  now: number
}):
  | { ok: true; question: string; options: string[]; endsAt: number | null }
  | { ok: false; problem: PollProblem } {
  const question = input.question.replace(/\s+/g, " ").trim()
  if (!question || question.length > POLL_QUESTION_MAX)
    return { ok: false, problem: "poll_question" }
  if (input.photoCount) return { ok: false, problem: "poll_photos" }
  const options = input.options
    .map((option) => option.replace(/\s+/g, " ").trim())
    .filter(Boolean)
  if (options.length < POLL_MIN_OPTIONS || options.length > POLL_MAX_OPTIONS)
    return { ok: false, problem: "poll_too_few" }
  if (options.some((option) => option.length > POLL_OPTION_MAX))
    return { ok: false, problem: "poll_too_long" }
  const folded = options.map((option) => option.toLocaleLowerCase("sv"))
  if (new Set(folded).size !== folded.length)
    return { ok: false, problem: "poll_duplicate" }
  const length = POLL_DURATIONS[input.duration]
  return {
    ok: true,
    question,
    options,
    endsAt: length === null ? null : input.now + length,
  }
}

export function isOpen(endsAt: number | null, now: number): boolean {
  return endsAt === null || now < endsAt
}

export interface OptionResult {
  id: number
  label: string
  votes: number
  /** Whole percent; the column adds up to 100 (largest remainders). */
  percent: number
  leading: boolean
}

/** Results in option order, with percentages that add up to exactly 100. */
export function results(
  options: { id: number; label: string }[],
  counts: Map<number, number>,
): { options: OptionResult[]; total: number } {
  const total = options.reduce((sum, o) => sum + (counts.get(o.id) ?? 0), 0)
  const exact = options.map((o) =>
    total ? ((counts.get(o.id) ?? 0) * 100) / total : 0,
  )
  const percent = exact.map(Math.floor)
  let left = total ? 100 - percent.reduce((a, b) => a + b, 0) : 0
  const byRemainder = exact
    .map((value, i) => ({ i, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i)
  for (const { i } of byRemainder) {
    if (left <= 0) break
    percent[i] += 1
    left -= 1
  }
  const top = Math.max(0, ...options.map((o) => counts.get(o.id) ?? 0))
  return {
    total,
    options: options.map((o, i) => ({
      id: o.id,
      label: o.label,
      votes: counts.get(o.id) ?? 0,
      percent: percent[i],
      leading: top > 0 && (counts.get(o.id) ?? 0) === top,
    })),
  }
}

/** One side of a split: how many voted, and each option's share of them. */
export interface GroupResult {
  total: number
  /** Whole percent per option id (adds up to 100 when anyone voted). */
  percent: Record<number, number>
}

/**
 * The results split in two, like the old community polls' "Killar/Tjejer"
 * bars, but by the viewer's friends ("Dina polare") vs everyone else
 * ("Resten", the viewer included). Each side adds up to 100 on its own.
 */
export function splitResults(
  options: { id: number; label: string }[],
  votes: { optionId: number; userId: number }[],
  isFriend: (userId: number) => boolean,
): { friends: GroupResult; rest: GroupResult } {
  const friends = new Map<number, number>()
  const rest = new Map<number, number>()
  for (const v of votes) {
    const side = isFriend(v.userId) ? friends : rest
    side.set(v.optionId, (side.get(v.optionId) ?? 0) + 1)
  }
  const group = (counts: Map<number, number>): GroupResult => {
    const shown = results(options, counts)
    return {
      total: shown.total,
      percent: Object.fromEntries(shown.options.map((o) => [o.id, o.percent])),
    }
  }
  return { friends: group(friends), rest: group(rest) }
}
