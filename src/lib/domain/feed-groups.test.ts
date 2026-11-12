import { describe, expect, it } from "vite-plus/test"
import { GROUP_WINDOW_MS, groupFeed, shortList } from "./feed-groups.ts"

type Item = { id: number; kind: string; createdAt: number; tag?: string }
const HOUR = 60 * 60 * 1000
const key = (item: Item) =>
  item.kind === "level_up" || item.kind === "wall_post"
    ? `${item.kind}:${item.tag}`
    : null
const adjacentOnly = (k: string) => k.startsWith("wall_post")
const at = (h: number) => 100 * HOUR - h * HOUR

describe("groupFeed", () => {
  it("folds level-ups to the same level into the newest, across the page", () => {
    const items: Item[] = [
      { id: 1, kind: "level_up", createdAt: at(0), tag: "2" },
      { id: 2, kind: "post", createdAt: at(1) },
      { id: 3, kind: "level_up", createdAt: at(2), tag: "2" },
      { id: 4, kind: "level_up", createdAt: at(3), tag: "3" },
      { id: 5, kind: "post", createdAt: at(4) },
      { id: 6, kind: "level_up", createdAt: at(5), tag: "2" },
    ]
    const out = groupFeed(items, key, adjacentOnly)
    expect(
      out.map((e) =>
        e.kind === "group" ? e.items.map((i) => i.id) : e.item.id,
      ),
    ).toEqual([[1, 3, 6], 2, 4, 5])
  })

  it("leaves happenings far apart in time on their own", () => {
    const items: Item[] = [
      { id: 1, kind: "level_up", createdAt: at(0), tag: "2" },
      {
        id: 2,
        kind: "level_up",
        createdAt: at(0) - GROUP_WINDOW_MS - 1,
        tag: "2",
      },
    ]
    expect(groupFeed(items, key, adjacentOnly).map((e) => e.kind)).toEqual([
      "one",
      "one",
    ])
  })

  it("folds wall posts only when they're next to each other on one wall", () => {
    const items: Item[] = [
      { id: 1, kind: "wall_post", createdAt: at(0), tag: "anna" },
      { id: 2, kind: "wall_post", createdAt: at(1), tag: "anna" },
      { id: 3, kind: "wall_post", createdAt: at(2), tag: "erik" },
      { id: 4, kind: "post", createdAt: at(3) },
      { id: 5, kind: "wall_post", createdAt: at(4), tag: "anna" },
    ]
    const out = groupFeed(items, key, adjacentOnly)
    expect(
      out.map((e) =>
        e.kind === "group" ? e.items.map((i) => i.id) : e.item.id,
      ),
    ).toEqual([[1, 2], 3, 4, 5])
  })

  it("keeps everything else as it is, in order", () => {
    const items: Item[] = [
      { id: 1, kind: "post", createdAt: at(0) },
      { id: 2, kind: "friends", createdAt: at(1) },
    ]
    expect(groupFeed(items, key, adjacentOnly)).toEqual([
      { kind: "one", item: items[0] },
      { kind: "one", item: items[1] },
    ])
  })
})

describe("shortList", () => {
  it("shows up to the max, plus one more rather than 'and 1 more'", () => {
    expect(shortList(["A", "B", "C"])).toEqual({
      shown: ["A", "B", "C"],
      more: 0,
    })
    expect(shortList(["A", "B", "C", "D"])).toEqual({
      shown: ["A", "B", "C", "D"],
      more: 0,
    })
    expect(shortList(["A", "B", "C", "D", "E"])).toEqual({
      shown: ["A", "B", "C"],
      more: 2,
    })
  })
})
