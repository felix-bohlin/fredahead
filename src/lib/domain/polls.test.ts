import { describe, expect, it } from "vite-plus/test"
import {
  checkPoll,
  isOpen,
  isPollInput,
  parseDuration,
  POLL_OPTION_MAX,
  results,
  splitResults,
} from "./polls.ts"
import { DAY } from "./time.ts"

const now = Date.UTC(2026, 10, 28, 12)
const poll = (over: Partial<Parameters<typeof checkPoll>[0]>) =>
  checkPoll({
    question: "Tårta?",
    options: ["Prinsesstårta", "Kladdkaka", "", ""],
    duration: "none",
    photoCount: 0,
    now,
    ...over,
  })

describe("making a poll", () => {
  it("trims, drops empty options and sets the end", () => {
    expect(
      poll({
        question: "  Vilken  tårta? ",
        options: [" A ", "", "B"],
        duration: "3d",
      }),
    ).toEqual({
      ok: true,
      question: "Vilken tårta?",
      options: ["A", "B"],
      endsAt: now + 3 * DAY,
    })
    expect(poll({})).toMatchObject({ ok: true, endsAt: null })
  })

  it("refuses what doesn't make a poll", () => {
    expect(poll({ question: " " })).toEqual({
      ok: false,
      problem: "poll_question",
    })
    expect(poll({ options: ["Bara en"] })).toEqual({
      ok: false,
      problem: "poll_too_few",
    })
    expect(poll({ options: ["1", "2", "3", "4", "5", "6", "7"] })).toEqual({
      ok: false,
      problem: "poll_too_few",
    })
    expect(poll({ options: ["a".repeat(POLL_OPTION_MAX + 1), "b"] })).toEqual({
      ok: false,
      problem: "poll_too_long",
    })
    expect(poll({ options: ["Ja", "ja"] })).toEqual({
      ok: false,
      problem: "poll_duplicate",
    })
    expect(poll({ photoCount: 1 })).toEqual({
      ok: false,
      problem: "poll_photos",
    })
  })

  it("is a poll as soon as an option is filled in", () => {
    expect(isPollInput(["", " "])).toBe(false)
    expect(isPollInput(["", "Ja"])).toBe(true)
  })

  it("reads durations safely", () => {
    expect(parseDuration("7d")).toBe("7d")
    expect(parseDuration("forever")).toBe("none")
    expect(parseDuration(null)).toBe("none")
  })

  it("is open until it ends", () => {
    expect(isOpen(null, now)).toBe(true)
    expect(isOpen(now + 1, now)).toBe(true)
    expect(isOpen(now, now)).toBe(false)
  })
})

describe("results", () => {
  const options = [
    { id: 1, label: "A" },
    { id: 2, label: "B" },
    { id: 3, label: "C" },
  ]

  it("add up to exactly 100 percent", () => {
    const { options: shown, total } = results(
      options,
      new Map([
        [1, 1],
        [2, 1],
        [3, 1],
      ]),
    )
    expect(total).toBe(3)
    expect(shown.map((o) => o.percent)).toEqual([34, 33, 33])
    expect(shown.every((o) => o.leading)).toBe(true)
  })

  it("mark the leader and handle no votes", () => {
    const voted = results(
      options,
      new Map([
        [2, 3],
        [3, 1],
      ]),
    )
    expect(voted.options.map((o) => [o.votes, o.percent, o.leading])).toEqual([
      [0, 0, false],
      [3, 75, true],
      [1, 25, false],
    ])
    const empty = results(options, new Map())
    expect(empty.total).toBe(0)
    expect(empty.options.map((o) => o.percent)).toEqual([0, 0, 0])
    expect(empty.options.some((o) => o.leading)).toBe(false)
  })
})

describe("splitResults", () => {
  const options = [
    { id: 1, label: "A" },
    { id: 2, label: "B" },
  ]
  it("splits votes into friends and the rest, each adding up to 100", () => {
    const friends = new Set([10, 11, 12])
    const split = splitResults(
      options,
      [
        { optionId: 1, userId: 10 },
        { optionId: 1, userId: 11 },
        { optionId: 2, userId: 12 },
        { optionId: 2, userId: 20 },
      ],
      (id) => friends.has(id),
    )
    expect(split.friends).toEqual({ total: 3, percent: { 1: 67, 2: 33 } })
    expect(split.rest).toEqual({ total: 1, percent: { 1: 0, 2: 100 } })
  })

  it("a side nobody voted on is all zeros", () => {
    const split = splitResults(
      options,
      [{ optionId: 1, userId: 5 }],
      () => false,
    )
    expect(split.friends).toEqual({ total: 0, percent: { 1: 0, 2: 0 } })
  })
})
