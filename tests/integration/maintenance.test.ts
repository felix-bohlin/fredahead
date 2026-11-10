import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import {
  deviceLinks,
  photos,
  r2Trash,
  sessions,
} from "../../src/lib/server/db/schema.ts"
import { backup, sweep } from "../../src/lib/server/services/maintenance.ts"
import { addComposerPhoto } from "../../src/lib/server/services/photos.ts"
import { createPost } from "../../src/lib/server/services/posts.ts"
import { freshDb } from "./d1.ts"
import { makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

const DAY = 24 * 60 * 60 * 1000
const now = Date.UTC(2026, 10, 25, 3, 17)

describe("sweep", () => {
  it("removes never-posted composer photos, expired sessions and old device links", async () => {
    const anna: Viewer = {
      id: await makeUser(env.db),
      role: "member",
      status: "active",
    }
    const add = async (at: number, key: string) => {
      const added = await addComposerPhoto(env.db, {
        uploader: anna,
        key,
        width: 10,
        height: 10,
        bytes: 1,
        now: at,
      })
      if (!added.ok) throw new Error("photo")
      return added.id
    }
    await add(now - 2 * DAY, "oldcomposerphoto000001")
    const fresh = await add(now - 60_000, "freshcomposerphoto0001")
    const posted = await add(now - 3 * DAY, "postedcomposerphoto001")
    await createPost(env.db, {
      author: anna,
      body: "",
      photoIds: [posted],
      now: now - 3 * DAY,
    })
    await env.media.put("p/oldcomposerphoto000001/f", "x")

    await env.db.insert(sessions).values([
      {
        id: "expired",
        userId: anna.id,
        createdVia: "passkey",
        createdAt: now - 400 * DAY,
        expiresAt: now - 1,
      },
      {
        id: "valid",
        userId: anna.id,
        createdVia: "passkey",
        createdAt: now,
        expiresAt: now + DAY,
      },
    ])
    await env.db.insert(deviceLinks).values([
      {
        id: "dl-old",
        code: "AAAAAA",
        pollSecretHash: "x",
        status: "denied",
        createdAt: now - 3 * DAY,
        expiresAt: now - 2 * DAY,
      },
      {
        id: "dl-new",
        code: "BBBBBB",
        pollSecretHash: "x",
        createdAt: now,
        expiresAt: now + 60_000,
      },
    ])

    const report = await sweep(env.db, env.media, now)
    expect(report.unattachedPhotos).toBe(1)
    const left = (await env.db.select({ id: photos.id }).from(photos))
      .map((p) => p.id)
      .sort()
    expect(left).toEqual([fresh, posted].sort())
    expect(await env.media.get("p/oldcomposerphoto000001/f")).toBeNull()
    expect(await env.db.select().from(r2Trash)).toEqual([])
    expect(
      (await env.db.select({ id: sessions.id }).from(sessions)).map(
        (s) => s.id,
      ),
    ).toEqual(["valid"])
    expect(
      (await env.db.select({ id: deviceLinks.id }).from(deviceLinks)).map(
        (d) => d.id,
      ),
    ).toEqual(["dl-new"])
  })
})

describe("backup", () => {
  it("writes every table as JSON to R2", async () => {
    const result = await backup(env.d1, env.media, now)
    expect(result.key).toBe("d1/2026-11-25.json")
    expect(result.tables).toBeGreaterThan(25)
    const object = await env.media.get(result.key)
    const text = await object!.text()
    const parsed = JSON.parse(text) as {
      version: number
      tables: Record<string, unknown[]>
    }
    expect(parsed.version).toBe(1)
    expect(parsed.tables.users.length).toBeGreaterThan(0)
    expect(Object.keys(parsed.tables)).toContain("reactions")
    expect(Object.keys(parsed.tables)).not.toContain("sqlite_sequence")
  })
})
