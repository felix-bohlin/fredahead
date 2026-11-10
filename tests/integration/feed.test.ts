import { afterAll, beforeEach, describe, expect, it } from "vite-plus/test"
import type { Viewer } from "../../src/lib/domain/permissions.ts"
import { activities } from "../../src/lib/server/db/schema.ts"
import { feedPage } from "../../src/lib/server/services/feed.ts"
import {
  addComposerPhoto,
  addPhoto,
  createAlbum,
  deletePhoto,
} from "../../src/lib/server/services/photos.ts"
import {
  createPost,
  editPost,
  postById,
} from "../../src/lib/server/services/posts.ts"
import {
  deletePost,
  writeOnWall,
} from "../../src/lib/server/services/profiles.ts"
import { freshDb } from "./d1.ts"
import { makeUser, stats } from "./fixtures.ts"
import { newId } from "../../src/lib/domain/ids.ts"

// A fresh database per test: the feed is global, so tests mustn't share one.
let env: Awaited<ReturnType<typeof freshDb>> | undefined
beforeEach(async () => {
  await env?.dispose()
  env = await freshDb()
})
afterAll(() => env?.dispose())
const db = () => env!.db

let clock = Date.UTC(2026, 10, 22, 12)
const tick = () => (clock += 1000)
const member = async (
  role: "member" | "admin" = "member",
): Promise<Viewer> => ({
  id: await makeUser(db()),
  role,
  status: "active",
})
let keyN = 0
const composerPhoto = async (uploader: Viewer) => {
  const added = await addComposerPhoto(db(), {
    uploader,
    key: `composer${String(++keyN).padStart(14, "0")}`,
    width: 800,
    height: 600,
    bytes: 1000,
    now: tick(),
  })
  if (!added.ok) throw new Error("photo")
  return added.id
}

describe("timeline posts", () => {
  it("puts your posts on the feed as post cards", async () => {
    const anna = await member()
    const created = await createPost(db(), {
      author: anna,
      body: "  Hej allihop!\r\n ",
      photoIds: [],
      now: tick(),
    })
    if (!created.ok) throw new Error(created.problem)

    const { items, next } = await feedPage(db(), { viewer: anna, tab: "all" })
    expect(next).toBeNull()
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      kind: "post",
      post: {
        id: created.postId,
        body: "Hej allihop!",
        author: { id: anna.id },
        wallOwner: null,
        photos: [],
        canEdit: true,
        canDelete: true,
      },
    })
    expect(
      await createPost(db(), {
        author: anna,
        body: " ",
        photoIds: [],
        now: tick(),
      }),
    ).toEqual({
      ok: false,
      problem: "empty",
    })
  })

  it("attaches composer photos in order, once, and only your own", async () => {
    const anna = await member()
    const erik = await member()
    const first = await composerPhoto(anna)
    const second = await composerPhoto(anna)
    const eriks = await composerPhoto(erik)
    // Unattached photos don't count yet.
    expect((await stats(db(), anna.id)).photos).toBe(0)

    expect(
      await createPost(db(), {
        author: anna,
        body: "",
        photoIds: [eriks],
        now: tick(),
      }),
    ).toEqual({ ok: false, problem: "photos" })
    const created = await createPost(db(), {
      author: anna,
      body: "",
      photoIds: [second, first],
      now: tick(),
    })
    if (!created.ok) throw new Error(created.problem)
    expect(
      (await postById(db(), created.postId))?.photos.map((p) => p.id),
    ).toEqual([second, first])
    expect((await stats(db(), anna.id)).photos).toBe(2)
    // A photo can't be posted twice.
    expect(
      await createPost(db(), {
        author: anna,
        body: "igen",
        photoIds: [first],
        now: tick(),
      }),
    ).toEqual({ ok: false, problem: "photos" })
    // Nothing from the failed batches was written.
    expect(await db().select().from(activities)).toHaveLength(1)
  })

  it("lets authors edit; words are optional only with photos", async () => {
    const anna = await member()
    const erik = await member()
    const text = await createPost(db(), {
      author: anna,
      body: "Före",
      photoIds: [],
      now: tick(),
    })
    const withPhoto = await createPost(db(), {
      author: anna,
      body: "Bild",
      photoIds: [await composerPhoto(anna)],
      now: tick(),
    })
    if (!text.ok || !withPhoto.ok) throw new Error("posts")

    expect(
      await editPost(db(), {
        viewer: erik,
        postId: text.postId,
        body: "Hack",
        now: tick(),
      }),
    ).toBe("not_allowed")
    expect(
      await editPost(db(), {
        viewer: anna,
        postId: text.postId,
        body: " ",
        now: tick(),
      }),
    ).toBe("empty")
    const editedAt = tick()
    expect(
      await editPost(db(), {
        viewer: anna,
        postId: text.postId,
        body: "Efter",
        now: editedAt,
      }),
    ).toBe("saved")
    expect(await postById(db(), text.postId)).toMatchObject({
      body: "Efter",
      editedAt,
    })
    expect(
      await editPost(db(), {
        viewer: anna,
        postId: withPhoto.postId,
        body: "",
        now: tick(),
      }),
    ).toBe("saved")
  })
})

describe("feed", () => {
  it("mixes posts and events, filters by tab and pages with a cursor", async () => {
    const anna = await member()
    const erik = await member()
    const wall = await writeOnWall(db(), {
      author: erik,
      wallOwnerId: anna.id,
      body: "Grattis!",
      now: tick(),
    })
    if (!wall.ok) throw new Error("wall")
    const joinedAt = tick()
    await db()
      .insert(activities)
      .values({
        id: newId(joinedAt),
        kind: "joined",
        feedClass: "event",
        actorId: erik.id,
        createdAt: joinedAt,
        updatedAt: joinedAt,
      })
    for (let i = 0; i < 17; i++)
      await createPost(db(), {
        author: anna,
        body: `Inlägg ${i}`,
        photoIds: [],
        now: tick(),
      })

    const first = await feedPage(db(), { viewer: anna, tab: "all" })
    expect(first.items).toHaveLength(16)
    expect(first.items[0]).toMatchObject({
      kind: "post",
      post: { body: "Inlägg 16" },
    })
    const second = await feedPage(db(), {
      viewer: anna,
      tab: "all",
      before: first.next!,
    })
    expect(second.items.map((item) => item.kind)).toEqual([
      "post",
      "joined",
      "wall_post",
    ])
    expect(second.next).toBeNull()
    // Fewer than a page above it: "newer" is the top.
    expect(first.newer).toBeNull()
    expect(second.newer).toBeNull()

    // With JavaScript, "show older" grows the newest page instead.
    const grown = await feedPage(db(), { viewer: anna, tab: "all", pages: 2 })
    expect(grown.items.map((item) => item.id)).toEqual(
      [...first.items, ...second.items].map((item) => item.id),
    )
    expect(grown.next).toBeNull()

    // A page further down links to the full page right above it.
    const third = await feedPage(db(), {
      viewer: anna,
      tab: "all",
      before: second.items[1].id,
    })
    expect(third.newer).not.toBeNull()
    const back = await feedPage(db(), {
      viewer: anna,
      tab: "all",
      before: third.newer!,
    })
    expect(back.items).toHaveLength(16)
    // It ends right above the page it was linked from.
    expect(back.items.at(-1)!.id).toBe(second.items[1].id)
    expect(second.items[2]).toMatchObject({
      kind: "wall_post",
      actor: { id: erik.id },
      target: { id: anna.id },
      // Wall owners may delete what others write on their wall.
      post: { body: "Grattis!", canEdit: false, canDelete: true },
    })

    const events = await feedPage(db(), { viewer: anna, tab: "events" })
    expect(events.items.map((item) => item.kind)).toEqual([
      "joined",
      "wall_post",
    ])
    const postsOnly = await feedPage(db(), { viewer: anna, tab: "posts" })
    expect(postsOnly.items.every((item) => item.kind === "post")).toBe(true)

    // Deleting the wall post takes its event with it.
    expect(await deletePost(db(), anna, wall.postId)).toBe("deleted")
    expect(
      (await feedPage(db(), { viewer: anna, tab: "events" })).items.map(
        (i) => i.kind,
      ),
    ).toEqual(["joined"])
  })

  it("shows photo events with their album and newest photos, until they're all gone", async () => {
    const anna = await member()
    const album = await createAlbum(db(), {
      viewer: anna,
      title: "Fest",
      shared: false,
      now: tick(),
    })
    if (!album.ok) throw new Error("album")
    const ids: number[] = []
    for (let i = 0; i < 5; i++) {
      const added = await addPhoto(db(), {
        uploader: anna,
        albumId: album.id,
        key: `album${String(i).padStart(15, "0")}`,
        width: 10,
        height: 10,
        bytes: 1,
        caption: null,
        now: tick(),
      })
      if (added.ok) ids.push(added.id)
    }
    const [event] = (await feedPage(db(), { viewer: anna, tab: "events" }))
      .items
    expect(event).toMatchObject({
      kind: "photos",
      actor: { id: anna.id },
      album: { id: album.id, title: "Fest" },
      count: 5,
    })
    // The four newest, newest first.
    if (event.kind !== "photos") throw new Error("kind")
    expect(event.photos.map((p) => p.id)).toEqual(ids.slice(1).reverse())

    for (const id of ids) await deletePhoto(db(), anna, id)
    expect(
      (await feedPage(db(), { viewer: anna, tab: "events" })).items,
    ).toEqual([])
  })
})
