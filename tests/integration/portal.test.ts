/**
 * Portalen and its pieces: the site style on the session, moods on the
 * status, the "LAJV!" ticker and member counter, and polls split by friends.
 */
import { and, eq } from "drizzle-orm"
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import {
  checkSession,
  clearSessionCache,
  newSession,
} from "../../src/lib/server/auth/session.ts"
import {
  activities,
  friendships,
  shouts,
  users,
} from "../../src/lib/server/db/schema.ts"
import { setStatus } from "../../src/lib/server/services/friends.ts"
import {
  createPoll,
  pollsFor,
  vote,
} from "../../src/lib/server/services/polls.ts"
import {
  setSiteStyle,
  spotlight,
} from "../../src/lib/server/services/profiles.ts"
import { memberCount, ticker } from "../../src/lib/server/services/ticker.ts"
import { freshDb } from "./d1.ts"
import { makeUser, nextId } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())
beforeEach(() => clearSessionCache())

let clock = Date.UTC(2026, 10, 30, 12)
const tick = (ms = 1000) => (clock += ms)
const member = async (username: string): Promise<Viewer> => ({
  id: await makeUser(env.db, { username, displayName: username }),
  role: "member",
  status: "active",
})

describe("site style", () => {
  it("is Klistermärke until changed, and the session sees a change at once", async () => {
    const anna = await member("po_anna")
    const s = await newSession(env.db, {
      userId: anna.id,
      via: "passkey",
      now: clock,
    })
    await s.insert
    const first = await checkSession(env.db, s.token, clock)
    expect(first.status === "valid" && first.user.siteStyle).toBe("sticker")
    await setSiteStyle(env.db, anna.id, "portal")
    // No clearSessionCache(): setSiteStyle drops the cached session itself.
    const after = await checkSession(env.db, s.token, clock + 1)
    expect(after.status === "valid" && after.user.siteStyle).toBe("portal")
  })
})

describe("moods", () => {
  it("go with the status, on their own too, and clear with it", async () => {
    const bo = await member("po_bo")
    expect(
      await setStatus(env.db, {
        viewer: bo,
        text: "Plugga",
        mood: "trott",
        now: tick(),
      }),
    ).toBe("saved")
    const read = async () =>
      (
        await env.db
          .select({ text: users.statusText, mood: users.statusMood })
          .from(users)
          .where(eq(users.id, bo.id))
      )[0]
    expect(await read()).toEqual({ text: "Plugga", mood: "trott" })

    // A mood without words is still news (merged into the hour's event).
    expect(
      await setStatus(env.db, {
        viewer: bo,
        text: " ",
        mood: "festsugen",
        now: tick(),
      }),
    ).toBe("saved")
    expect(await read()).toEqual({ text: null, mood: "festsugen" })
    const events = await env.db
      .select({ data: activities.data })
      .from(activities)
      .where(and(eq(activities.kind, "status"), eq(activities.actorId, bo.id)))
    expect(events).toEqual([{ data: { text: "", mood: "festsugen" } }])

    expect(
      await setStatus(env.db, {
        viewer: bo,
        text: "",
        mood: null,
        now: tick(),
      }),
    ).toBe("cleared")
    expect(await read()).toEqual({ text: null, mood: null })
  })
})

describe("ticker", () => {
  it("mixes the latest shouts with happenings, and counts active members", async () => {
    const before = await memberCount(env.db)
    const cia = await member("po_cia")
    await makeUser(env.db, { username: "po_ghost", status: "placeholder" })
    expect(await memberCount(env.db)).toBe(before + 1)

    for (const body of ["ett", "två", "tre"])
      await env.db
        .insert(shouts)
        .values({ id: nextId(), authorId: cia.id, body, createdAt: tick() })
    await setStatus(env.db, {
      viewer: cia,
      text: "Kollar på tv",
      mood: "glad",
      now: tick(),
    })

    const { items, members } = await ticker(env.db)
    expect(members).toBe(before + 1)
    // Newest shouts first, then the newest happening.
    expect(items.slice(0, 3)).toMatchObject([
      { kind: "shout", text: "tre", author: { username: "po_cia" } },
      { kind: "shout", text: "två" },
      {
        kind: "status",
        text: "Kollar på tv",
        mood: "glad",
        actor: { username: "po_cia" },
      },
    ])
  })
})

describe("polls split by friends", () => {
  it("each viewer sees their own friends' votes against the rest", async () => {
    const [dan, eva, fia, gus] = await Promise.all(
      ["po_dan", "po_eva", "po_fia", "po_gus"].map(member),
    )
    // Dan is friends with Eva only.
    const [low, high] = dan.id < eva.id ? [dan.id, eva.id] : [eva.id, dan.id]
    await env.db
      .insert(friendships)
      .values({ userLow: low, userHigh: high, createdAt: clock })

    const poll = await createPoll(env.db, {
      author: dan,
      question: "Bästa godiset?",
      options: ["Ahlgrens bilar", "Plopp"],
      duration: "none",
      photoCount: 0,
      now: tick(),
    })
    if (!poll.ok) throw new Error(poll.problem)
    const view = async (viewer: Viewer) =>
      (
        await pollsFor(
          env.db,
          viewer.id,
          [{ id: poll.postId, endsAt: null }],
          clock,
        )
      ).get(poll.postId)!
    const [bilar, plopp] = (await view(dan)).options.map((o) => o.id)
    await vote(env.db, {
      viewer: eva,
      postId: poll.postId,
      optionId: bilar,
      now: tick(),
    })
    await vote(env.db, {
      viewer: fia,
      postId: poll.postId,
      optionId: plopp,
      now: tick(),
    })
    await vote(env.db, {
      viewer: gus,
      postId: poll.postId,
      optionId: plopp,
      now: tick(),
    })

    const forDan = await view(dan)
    expect(forDan.split.friends).toEqual({
      total: 1,
      percent: { [bilar]: 100, [plopp]: 0 },
    })
    expect(forDan.split.rest).toEqual({
      total: 2,
      percent: { [bilar]: 0, [plopp]: 100 },
    })
    // Gus has no friends here: everyone is "the rest".
    expect((await view(gus)).split.friends.total).toBe(0)
  })
})

describe("spotlight", () => {
  it("only active members, the ones with a picture first", async () => {
    await makeUser(env.db, { username: "po_pic", avatarKey: "abc" })
    const stars = await spotlight(env.db, 50)
    expect(stars[0].avatarKey).not.toBeNull()
    expect(stars.map((s) => s.username)).not.toContain("po_ghost")
  })
})
