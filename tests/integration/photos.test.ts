import { eq, sql } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import { mediaKeys } from "../../src/lib/domain/images.ts"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import { r2Trash, users } from "../../src/lib/server/db/schema.ts"
import { drainTrash, putImagePair } from "../../src/lib/server/media.ts"
import {
  addComposerPhoto,
  deletePhoto,
  photoById,
  setAvatar,
  setCaption,
} from "../../src/lib/server/services/photos.ts"
import { createPost } from "../../src/lib/server/services/posts.ts"
import { freshDb } from "./d1.ts"
import { makeUser, stats } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

const t0 = Date.UTC(2026, 10, 22, 12)
// Ids are time-based (ms × 1024 + random), so every write gets its own ms.
let clock = t0 + 10 * 60 * 1000
const tick = () => (clock += 1)
const viewer = (id: number, role: "member" | "admin" = "member"): Viewer => ({
  id,
  role,
  status: "active",
})
let keyN = 0

/** A post with one photo, the way the composer makes it. */
async function postedPhoto(uploader: Viewer) {
  const added = await addComposerPhoto(env.db, {
    uploader,
    key: `key${String(++keyN).padStart(20, "0")}`,
    width: 2048,
    height: 1536,
    bytes: 500_000,
    now: tick(),
  })
  if (!added.ok) throw new Error("photo")
  const post = await createPost(env.db, {
    author: uploader,
    body: "",
    photoIds: [added.id],
    now: tick(),
  })
  if (!post.ok) throw new Error(post.problem)
  return { id: added.id, postId: post.postId }
}

describe("photos", () => {
  it("only active members upload", async () => {
    const placeholder: Viewer = {
      id: await makeUser(env.db),
      role: "member",
      status: "placeholder",
    }
    expect(
      await addComposerPhoto(env.db, {
        uploader: placeholder,
        key: "placeholder-key-00000",
        width: 10,
        height: 10,
        bytes: 1,
        now: tick(),
      }),
    ).toEqual({ ok: false, problem: "not_allowed" })
  })

  it("shows a posted photo with its post, and lets the uploader caption it", async () => {
    const anna = viewer(await makeUser(env.db))
    const { id, postId } = await postedPhoto(anna)
    expect(await photoById(env.db, id)).toMatchObject({
      id,
      uploaderId: anna.id,
      postId,
      caption: null,
    })
    expect(await setCaption(env.db, viewer(9999), id, "Hej")).toBe(
      "not_allowed",
    )
    expect(await setCaption(env.db, anna, 1, "Hej")).toBe("not_found")
    expect(await setCaption(env.db, anna, id, "Kalas!")).toBe("saved")
    expect((await photoById(env.db, id))?.caption).toBe("Kalas!")
  })

  it("lets the uploader and admins delete, and queues R2 cleanup", async () => {
    const erik = viewer(await makeUser(env.db))
    const olle = viewer(await makeUser(env.db))
    const admin = viewer(await makeUser(env.db), "admin")
    const eriks = await postedPhoto(erik)
    const another = await postedPhoto(erik)

    expect(await deletePhoto(env.db, olle, eriks.id)).toEqual({
      ok: false,
      problem: "not_allowed",
    })
    const { key } = (await photoById(env.db, eriks.id))!
    expect(await deletePhoto(env.db, erik, eriks.id)).toEqual({
      ok: true,
      postId: eriks.postId,
    })
    expect(await photoById(env.db, eriks.id)).toBeNull()
    expect((await stats(env.db, erik.id)).photos).toBe(1)
    const keys = mediaKeys("photo", key)
    const trash = await env.db
      .select({ key: r2Trash.key })
      .from(r2Trash)
      .where(sql`key LIKE ${`p/${key}/%`}`)
    expect(trash.map((row) => row.key).sort()).toEqual([keys.full, keys.thumb])

    expect(await deletePhoto(env.db, admin, another.id)).toEqual({
      ok: true,
      postId: another.postId,
    })
    expect((await stats(env.db, erik.id)).photos).toBe(0)
  })
})

describe("R2 and avatars", () => {
  it("stores pairs, and drains trashed objects (deleted photos, replaced avatars)", async () => {
    const anna = await makeUser(env.db)
    const blob = (text: string) => new Blob([text])
    const first = mediaKeys("avatar", "first-avatar-key-0000")
    const second = mediaKeys("avatar", "second-avatar-key-000")
    await putImagePair(
      env.media,
      first,
      { body: blob("full"), type: "image/webp" },
      { body: blob("thumb"), type: "image/webp" },
    )
    const stored = await env.media.get(first.full)
    expect(await stored?.text()).toBe("full")
    expect(stored?.httpMetadata?.contentType).toBe("image/webp")
    expect(stored?.httpMetadata?.cacheControl).toContain("immutable")

    await setAvatar(env.db, anna, "first-avatar-key-0000")
    await setAvatar(env.db, anna, "second-avatar-key-000")
    const [row] = await env.db
      .select({ avatarKey: users.avatarKey })
      .from(users)
      .where(eq(users.id, anna))
    expect(row.avatarKey).toBe("second-avatar-key-000")
    expect(second.full).toBe("a/second-avatar-key-000/f")

    // The replaced avatar is in the trash; draining removes it from R2.
    const drained = await drainTrash(env.db, env.media, 1000)
    expect(drained).toBeGreaterThanOrEqual(2)
    expect(await env.media.get(first.full)).toBeNull()
    expect(await env.db.select().from(r2Trash)).toEqual([])

    // Removing the avatar trashes it too.
    await setAvatar(env.db, anna, null)
    expect(
      (await env.db.select({ key: r2Trash.key }).from(r2Trash))
        .map((r) => r.key)
        .sort(),
    ).toEqual([second.full, second.thumb])
  })
})
