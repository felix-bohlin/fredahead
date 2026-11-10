import { describe, expect, it } from "vite-plus/test"
import {
  checkPost,
  feedClassFor,
  MAX_POST_PHOTOS,
  FEED_MAX_PAGES,
  parseCursor,
  parsePages,
  parsePhotoIds,
  parseTab,
  photoCountOf,
  photoIdsOf,
  POST_MAX,
} from "./feed.ts"

describe("tabs and cursors", () => {
  it("falls back to all for unknown tabs", () => {
    expect(parseTab("posts")).toBe("posts")
    expect(parseTab("events")).toBe("events")
    expect(parseTab("nope")).toBe("all")
    expect(parseTab(null)).toBe("all")
    expect(feedClassFor("all")).toBeNull()
    expect(feedClassFor("posts")).toBe("post")
    expect(feedClassFor("events")).toBe("event")
  })

  it("accepts only positive integer cursors", () => {
    expect(parseCursor("1838563270000123")).toBe(1838563270000123)
    expect(parseCursor("0")).toBeUndefined()
    expect(parseCursor("-5")).toBeUndefined()
    expect(parseCursor("12abc")).toBeUndefined()
    expect(parseCursor("99999999999999999999")).toBeUndefined()
    expect(parseCursor(null)).toBeUndefined()
  })

  it("grows the newest page up to a cap", () => {
    expect(parsePages(null)).toBe(1)
    expect(parsePages("3")).toBe(3)
    expect(parsePages("0")).toBe(1)
    expect(parsePages("99")).toBe(FEED_MAX_PAGES)
    expect(parsePages("2.5")).toBe(1)
    expect(parsePages("x")).toBe(1)
  })
})

describe("activity data", () => {
  it("reads photo ids and counts defensively", () => {
    expect(photoIdsOf({ photoIds: [3, 2, "x", -1, 1.5] })).toEqual([3, 2])
    expect(photoIdsOf(null)).toEqual([])
    expect(photoIdsOf({ photoIds: "1,2" })).toEqual([])
    expect(photoCountOf({ count: 5, photoIds: [1] })).toBe(5)
    expect(photoCountOf({ photoIds: [1, 2] })).toBe(2)
  })
})

describe("checkPost", () => {
  it("needs words or photos", () => {
    expect(checkPost({ body: "  ", photoIds: [] })).toEqual({
      ok: false,
      problem: "empty",
    })
    expect(checkPost({ body: "", photoIds: [7] })).toEqual({
      ok: true,
      body: "",
      photoIds: [7],
    })
    expect(checkPost({ body: " Hej!\r\n\n\n\nDå ", photoIds: [] })).toEqual({
      ok: true,
      body: "Hej!\n\nDå",
      photoIds: [],
    })
  })

  it("limits length and photos, and de-duplicates photo ids", () => {
    expect(checkPost({ body: "x".repeat(POST_MAX + 1), photoIds: [] })).toEqual(
      { ok: false, problem: "too_long" },
    )
    const many = Array.from({ length: MAX_POST_PHOTOS + 1 }, (_, i) => i + 1)
    expect(checkPost({ body: "", photoIds: many })).toEqual({
      ok: false,
      problem: "too_many_photos",
    })
    expect(checkPost({ body: "a", photoIds: [2, 1, 2] })).toMatchObject({
      photoIds: [2, 1],
    })
  })

  it("parses the composer's photo id list", () => {
    expect(parsePhotoIds("12, 7,x,,0")).toEqual([12, 7])
    expect(parsePhotoIds(null)).toEqual([])
  })
})
