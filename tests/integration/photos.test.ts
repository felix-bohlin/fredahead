import { eq, sql } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import { mediaKeys } from "../../src/lib/domain/images.ts"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import { activities, r2Trash, users } from "../../src/lib/server/db/schema.ts"
import { drainTrash, putImagePair } from "../../src/lib/server/media.ts"
import {
  addPhoto,
  albumById,
  albumPhotos,
  allAlbums,
  createAlbum,
  deleteAlbum,
  deletePhoto,
  photoById,
  renameAlbum,
  setAvatar,
  setCaption,
  userAlbums,
} from "../../src/lib/server/services/photos.ts"
import { freshDb } from "./d1.ts"
import { makeUser, stats } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())

const hour = 60 * 60 * 1000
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
const photo = (uploader: Viewer, albumId: number, now: number) =>
  addPhoto(env.db, {
    uploader,
    albumId,
    key: `key${String(++keyN).padStart(20, "0")}`,
    width: 2048,
    height: 1536,
    bytes: 500_000,
    caption: null,
    now,
  })

describe("albums", () => {
  it("members make personal albums; only admins make shared ones", async () => {
    const anna = viewer(await makeUser(env.db))
    const admin = viewer(await makeUser(env.db), "admin")

    const mine = await createAlbum(env.db, {
      viewer: anna,
      title: "  Sommar\n2009 ",
      shared: false,
      now: tick(),
    })
    expect(mine.ok).toBe(true)
    expect(
      await createAlbum(env.db, {
        viewer: anna,
        title: "X",
        shared: true,
        now: tick(),
      }),
    ).toEqual({ ok: false, problem: "not_allowed" })
    expect(
      await createAlbum(env.db, {
        viewer: anna,
        title: " ",
        shared: false,
        now: tick(),
      }),
    ).toEqual({ ok: false, problem: "title" })
    const shared = await createAlbum(env.db, {
      viewer: admin,
      title: "Födelsedag 2026",
      shared: true,
      now: tick(),
    })
    if (!mine.ok || !shared.ok) throw new Error("albums")

    const album = await albumById(env.db, mine.id)
    expect(album).toMatchObject({
      title: "Sommar 2009",
      kind: "personal",
      ownerId: anna.id,
      photoCount: 0,
      coverKey: null,
    })
    expect((await albumById(env.db, shared.id))?.ownerId).toBeNull()

    // Shared albums are listed first.
    const all = await allAlbums(env.db)
    expect(all[0].id).toBe(shared.id)
    expect((await userAlbums(env.db, anna.id)).map((a) => a.id)).toEqual([
      mine.id,
    ])

    expect(await renameAlbum(env.db, anna, shared.id, "Nej")).toBe(
      "not_allowed",
    )
    expect(
      await renameAlbum(env.db, admin, shared.id, "Födelsedagen 2026"),
    ).toBe("renamed")
  })
})

describe("photos", () => {
  it("adds photos to your own and shared albums, not to other people's", async () => {
    const anna = viewer(await makeUser(env.db))
    const erik = viewer(await makeUser(env.db))
    const admin = viewer(await makeUser(env.db), "admin")
    const annas = await createAlbum(env.db, {
      viewer: anna,
      title: "Anna",
      shared: false,
      now: tick(),
    })
    const shared = await createAlbum(env.db, {
      viewer: admin,
      title: "Alla",
      shared: true,
      now: tick(),
    })
    if (!annas.ok || !shared.ok) throw new Error("albums")

    expect((await photo(anna, annas.id, tick())).ok).toBe(true)
    expect(await photo(erik, annas.id, tick())).toEqual({
      ok: false,
      problem: "not_allowed",
    })
    expect((await photo(erik, shared.id, tick())).ok).toBe(true)
    expect(await photo(erik, 999, tick())).toEqual({
      ok: false,
      problem: "gone",
    })

    expect((await stats(env.db, anna.id)).photos).toBe(1)
    expect((await stats(env.db, erik.id)).photos).toBe(1)
    const album = await albumById(env.db, shared.id)
    expect(album?.photoCount).toBe(1)
    expect(album?.coverKey).toMatch(/^key/)
  })

  it("merges a member's uploads to one album within the hour into one event", async () => {
    const anna = viewer(await makeUser(env.db))
    const album = await createAlbum(env.db, {
      viewer: anna,
      title: "Fest",
      shared: false,
      now: tick(),
    })
    if (!album.ok) throw new Error("album")
    const first = await photo(anna, album.id, t0 + 1000)
    const second = await photo(anna, album.id, t0 + 2000)
    const later = await photo(anna, album.id, t0 + 2 * hour)
    if (!first.ok || !second.ok || !later.ok) throw new Error("photos")

    const events = await env.db
      .select({
        data: activities.data,
        kind: activities.kind,
        feedClass: activities.feedClass,
      })
      .from(activities)
      .where(eq(activities.actorId, anna.id))
      .orderBy(activities.id)
    expect(events).toEqual([
      {
        kind: "photos",
        feedClass: "event",
        data: { albumId: album.id, count: 2, photoIds: [first.id, second.id] },
      },
      {
        kind: "photos",
        feedClass: "event",
        data: { albumId: album.id, count: 1, photoIds: [later.id] },
      },
    ])
  })

  it("pages newest first and finds neighbours for the photo page", async () => {
    const anna = viewer(await makeUser(env.db))
    const album = await createAlbum(env.db, {
      viewer: anna,
      title: "Många",
      shared: false,
      now: tick(),
    })
    if (!album.ok) throw new Error("album")
    const ids: number[] = []
    for (let i = 0; i < 3; i++) {
      const added = await photo(anna, album.id, tick())
      if (added.ok) ids.push(added.id)
    }
    const page = await albumPhotos(env.db, album.id)
    expect(page.photos.map((p) => p.id)).toEqual([...ids].reverse())
    expect(
      (await albumPhotos(env.db, album.id, ids[2])).photos.map((p) => p.id),
    ).toEqual([ids[1], ids[0]])

    const middle = await photoById(env.db, ids[1])
    expect(middle).toMatchObject({
      newer: ids[2],
      older: ids[0],
      albumTitle: "Många",
    })
    expect(await setCaption(env.db, viewer(9999), ids[1], "Hej")).toBe(
      "not_allowed",
    )
    expect(await setCaption(env.db, anna, 1, "Hej")).toBe("not_found")
    expect(await setCaption(env.db, anna, ids[1], "Kalas!")).toBe("saved")
    expect((await photoById(env.db, ids[1]))?.caption).toBe("Kalas!")
  })

  it("lets the uploader, the album owner and admins delete, and queues R2 cleanup", async () => {
    const anna = viewer(await makeUser(env.db))
    const erik = viewer(await makeUser(env.db))
    const olle = viewer(await makeUser(env.db))
    const admin = viewer(await makeUser(env.db), "admin")
    const shared = await createAlbum(env.db, {
      viewer: admin,
      title: "Delad",
      shared: true,
      now: tick(),
    })
    if (!shared.ok) throw new Error("album")
    const eriks = await photo(erik, shared.id, tick())
    if (!eriks.ok) throw new Error("photo")

    expect(await deletePhoto(env.db, olle, eriks.id)).toEqual({
      ok: false,
      problem: "not_allowed",
    })
    expect(await deletePhoto(env.db, anna, eriks.id)).toEqual({
      ok: false,
      problem: "not_allowed",
    })
    const { key } = (await photoById(env.db, eriks.id))!
    expect(await deletePhoto(env.db, erik, eriks.id)).toEqual({
      ok: true,
      albumId: shared.id,
    })
    expect(await photoById(env.db, eriks.id)).toBeNull()
    expect((await stats(env.db, erik.id)).photos).toBe(0)
    const keys = mediaKeys("photo", key)
    const trash = await env.db
      .select({ key: r2Trash.key })
      .from(r2Trash)
      .where(sql`key LIKE ${`p/${key}/%`}`)
    expect(trash.map((row) => row.key).sort()).toEqual([keys.full, keys.thumb])

    // Deleting an album takes its photos with it.
    const annas = await createAlbum(env.db, {
      viewer: anna,
      title: "Bort",
      shared: false,
      now: tick(),
    })
    if (!annas.ok) throw new Error("album")
    const inside = await photo(anna, annas.id, tick())
    if (!inside.ok) throw new Error("photo")
    expect(await deleteAlbum(env.db, erik, annas.id)).toBe("not_allowed")
    expect(await deleteAlbum(env.db, anna, annas.id)).toBe("deleted")
    expect(await photoById(env.db, inside.id)).toBeNull()
    expect(await deleteAlbum(env.db, anna, shared.id)).toBe("not_allowed")
    expect(await deleteAlbum(env.db, admin, shared.id)).toBe("deleted")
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
