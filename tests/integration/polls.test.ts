import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import { DAY } from "../../src/lib/domain/time.ts"
import {
  activities,
  friendships,
  notifications,
  userStats,
} from "../../src/lib/server/db/schema.ts"
import { feedPage } from "../../src/lib/server/services/feed.ts"
import {
  announcePollEnds,
  createPoll,
  pollsFor,
  vote,
} from "../../src/lib/server/services/polls.ts"
import { deletePost } from "../../src/lib/server/services/profiles.ts"
import { freshDb } from "./d1.ts"
import { makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

let clock = Date.UTC(2026, 10, 28, 12)
const tick = (ms = 1000) => (clock += ms)
const member = async (username: string): Promise<Viewer> => ({
  id: await makeUser(env.db, { username }),
  role: "member",
  status: "active",
})

async function makePoll(author: Viewer, duration: "none" | "1d" = "none") {
  const result = await createPoll(env.db, {
    author,
    question: "Vilken tårta på födelsedagen?",
    options: ["Prinsesstårta", "Kladdkaka", "Glass"],
    duration,
    photoCount: 0,
    now: tick(),
  })
  if (!result.ok) throw new Error(result.problem)
  const view = (
    await pollsFor(
      env.db,
      author.id,
      [{ id: result.postId, endsAt: null }],
      clock,
    )
  ).get(result.postId)!
  return { postId: result.postId, optionIds: view.options.map((o) => o.id) }
}

describe("polls", () => {
  it("one final vote each; results after voting; counts for points", async () => {
    const anna = await member("pl_anna")
    const bo = await member("pl_bo")
    const cia = await member("pl_cia")
    const { postId, optionIds } = await makePoll(anna)

    // Before voting: options, no results.
    let mine = (
      await pollsFor(env.db, bo.id, [{ id: postId, endsAt: null }], clock)
    ).get(postId)!
    expect(mine).toMatchObject({
      open: true,
      mine: null,
      showResults: false,
      total: 0,
      voters: {},
    })
    expect(mine.options.map((o) => o.label)).toEqual([
      "Prinsesstårta",
      "Kladdkaka",
      "Glass",
    ])

    expect(
      await vote(env.db, {
        viewer: bo,
        postId,
        optionId: optionIds[1],
        now: tick(),
      }),
    ).toBe("voted")
    expect(
      await vote(env.db, {
        viewer: bo,
        postId,
        optionId: optionIds[0],
        now: tick(),
      }),
    ).toBe("already")
    expect(
      await vote(env.db, {
        viewer: cia,
        postId,
        optionId: optionIds[1],
        now: tick(),
      }),
    ).toBe("voted")
    expect(
      await vote(env.db, {
        viewer: anna,
        postId,
        optionId: optionIds[2],
        now: tick(),
      }),
    ).toBe("voted")

    // Who voted what stays hidden until you've voted yourself.
    const [low, high] = [bo.id, cia.id].sort((a, b) => a - b)
    await env.db
      .insert(friendships)
      .values({ userLow: low, userHigh: high, createdAt: clock })
    const dana = await member("pl_dana0")
    const before = (
      await pollsFor(env.db, dana.id, [{ id: postId, endsAt: null }], clock)
    ).get(postId)!
    expect(before.voters).toEqual({})

    mine = (
      await pollsFor(env.db, bo.id, [{ id: postId, endsAt: null }], clock)
    ).get(postId)!
    expect(mine).toMatchObject({
      mine: optionIds[1],
      showResults: true,
      total: 3,
    })
    // Every option is listed, friends first (Cia), then the rest in voting order.
    const who = (id: number) =>
      mine.voters[id].map((voter) => [voter.username, voter.friend])
    expect(who(optionIds[0])).toEqual([])
    expect(who(optionIds[1])).toEqual([
      ["pl_cia", true],
      ["pl_bo", false],
    ])
    expect(who(optionIds[2])).toEqual([["pl_anna", false]])
    expect(mine.options.map((o) => [o.votes, o.percent, o.leading])).toEqual([
      [0, 0, false],
      [2, 67, true],
      [1, 33, false],
    ])
    const [stats] = await env.db
      .select({ votes: userStats.votes, polls: userStats.polls })
      .from(userStats)
      .where(eq(userStats.userId, bo.id))
    expect(stats.votes).toBe(1)
    const [annas] = await env.db
      .select({ polls: userStats.polls })
      .from(userStats)
      .where(eq(userStats.userId, anna.id))
    expect(annas.polls).toBe(1)
  })

  it("refuses options from another poll, unknown polls and placeholders", async () => {
    const dana = await member("pl_dana")
    const first = await makePoll(dana)
    const second = await makePoll(dana)
    expect(
      await vote(env.db, {
        viewer: dana,
        postId: first.postId,
        optionId: second.optionIds[0],
        now: tick(),
      }),
    ).toBe("not_found")
    expect(
      await vote(env.db, { viewer: dana, postId: 1, optionId: 1, now: tick() }),
    ).toBe("not_found")
    const bp: Viewer = {
      id: await makeUser(env.db, { username: "pl_bp", status: "placeholder" }),
      role: "member",
      status: "placeholder",
    }
    expect(
      await vote(env.db, {
        viewer: bp,
        postId: first.postId,
        optionId: first.optionIds[0],
        now: tick(),
      }),
    ).toBe("not_allowed")
  })

  it("closes at its end, shows results to everyone, and is announced once", async () => {
    const erik = await member("pl_erik")
    const filip = await member("pl_filip")
    const { postId, optionIds } = await makePoll(erik, "1d")
    const endsAt = clock + DAY - 1000 // created one tick before `clock`
    await vote(env.db, {
      viewer: erik,
      postId,
      optionId: optionIds[0],
      now: tick(),
    })

    const later = clock + 2 * DAY
    expect(
      await vote(env.db, {
        viewer: filip,
        postId,
        optionId: optionIds[1],
        now: later,
      }),
    ).toBe("closed")
    const view = (
      await pollsFor(env.db, filip.id, [{ id: postId, endsAt }], later)
    ).get(postId)!
    expect(view).toMatchObject({
      open: false,
      mine: null,
      showResults: true,
      total: 1,
    })

    expect(await announcePollEnds(env.db, later)).toBeGreaterThanOrEqual(1)
    expect(await announcePollEnds(env.db, later + 1000)).toBe(0)
    const events = await env.db
      .select({ kind: activities.kind })
      .from(activities)
      .where(eq(activities.coalesceKey, `poll_ended:${postId}`))
    expect(events).toEqual([{ kind: "poll_ended" }])
    const notes = await env.db
      .select({ recipientId: notifications.recipientId })
      .from(notifications)
      .where(eq(notifications.groupKey, `poll_ended:${postId}`))
    expect(notes).toEqual([{ recipientId: erik.id }])

    // The feed shows the poll post (with its results for the viewer) and the end event.
    const feed = await feedPage(env.db, { viewer: filip, tab: "all" })
    const post = feed.items.find(
      (item) => item.kind === "post" && item.post.id === postId,
    )
    expect(post?.kind === "post" && post.post.poll?.options).toHaveLength(3)
    expect(
      feed.items.some(
        (item) => item.kind === "poll_ended" && item.post.id === postId,
      ),
    ).toBe(true)
  })

  it("goes away with its post (options, votes, events)", async () => {
    const gun = await member("pl_gun")
    const { postId, optionIds } = await makePoll(gun)
    await vote(env.db, {
      viewer: gun,
      postId,
      optionId: optionIds[0],
      now: tick(),
    })
    expect(await deletePost(env.db, gun, postId)).toBe("deleted")
    expect(
      await pollsFor(env.db, gun.id, [{ id: postId, endsAt: null }], clock),
    ).toEqual(
      new Map([[postId, expect.objectContaining({ options: [], total: 0 })]]),
    )
    const [stats] = await env.db
      .select({ votes: userStats.votes })
      .from(userStats)
      .where(eq(userStats.userId, gun.id))
    expect(stats.votes).toBe(0)
  })
})
