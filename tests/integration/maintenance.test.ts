import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import {
  deviceLinks,
  photos,
  r2Trash,
  sessions,
} from "../../src/lib/server/db/schema.ts"
import { moveMedia, sweep } from "../../src/lib/server/services/maintenance.ts"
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

describe("moveMedia", () => {
  it("copies what the new bucket lacks, keeps types, and says when it's through", async () => {
    const type = { httpMetadata: { contentType: "image/webp" } }
    await env.mediaOld.put("a/moveavatar000000001/t", "old-thumb", type)
    await env.mediaOld.put("a/moveavatar000000001/f", "old-full", type)
    // Already copied (a member looked at it): left as it is.
    await env.mediaOld.put("p/movephoto0000000001/t", "old", type)
    await env.media.put("p/movephoto0000000001/t", "new", type)

    expect(await moveMedia(env.db, env.mediaOld, env.media)).toEqual({
      checked: 3,
      copied: 2,
      done: true,
    })
    const thumb = await env.media.get("a/moveavatar000000001/t")
    expect(await thumb?.text()).toBe("old-thumb")
    expect(thumb?.httpMetadata?.contentType).toBe("image/webp")
    expect(await (await env.media.get("p/movephoto0000000001/t"))?.text()).toBe(
      "new",
    )
    // Once through, later nights do nothing.
    expect(await moveMedia(env.db, env.mediaOld, env.media)).toEqual({
      checked: 0,
      copied: 0,
      done: true,
    })
  })
})
