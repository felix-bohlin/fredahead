/**
 * Folds repeated feed happenings into one row, so a busy evening reads as
 * "Anna, Jonas, Sara å 2 till klättrade till nivå 2" rather than five rows
 * in between the posts. Pure: the page groups the items it was given.
 *
 * - Level-ups to the same level, and members joining, fold into the newest
 *   one, wherever they are on the page, as long as they're close in time.
 * - Wall posts fold only when they're next to each other on the same wall,
 *   so a greeting never jumps ahead of the posts around it.
 */

/** How close in time (from the newest) happenings must be to fold together. */
export const GROUP_WINDOW_MS = 12 * 60 * 60 * 1000

export interface Groupable {
  id: number
  kind: string
  createdAt: number
}

export type Grouped<T> =
  | { kind: "one"; item: T }
  | { kind: "group"; key: string; items: T[] }

/**
 * @param key what may fold together (null for never), e.g. "level_up:2"
 * @param adjacentOnly keys that only fold with the item right before them
 */
export function groupFeed<T extends Groupable>(
  items: T[],
  key: (item: T) => string | null,
  adjacentOnly: (key: string) => boolean,
  windowMs = GROUP_WINDOW_MS,
): Grouped<T>[] {
  const out: Grouped<T>[] = []
  // For keys that fold across the page: where their group is in `out`.
  const open = new Map<string, Grouped<T> & { kind: "group" }>()
  for (const item of items) {
    const k = key(item)
    if (k === null) {
      out.push({ kind: "one", item })
      continue
    }
    if (adjacentOnly(k)) {
      const last = out.at(-1)
      const lastKey =
        last?.kind === "group" ? last.key : last ? key(last.item) : null
      const head = last?.kind === "group" ? last.items[0] : last?.item
      if (
        last &&
        head &&
        lastKey === k &&
        head.createdAt - item.createdAt <= windowMs
      ) {
        if (last.kind === "group") last.items.push(item)
        else
          out[out.length - 1] = {
            kind: "group",
            key: k,
            items: [last.item, item],
          }
        continue
      }
      out.push({ kind: "one", item })
      continue
    }
    const group = open.get(k)
    if (group && group.items[0].createdAt - item.createdAt <= windowMs) {
      group.items.push(item)
      continue
    }
    const fresh = { kind: "group" as const, key: k, items: [item] }
    open.set(k, fresh)
    out.push(fresh)
  }
  // A group of one is just the item.
  return out.map((entry) =>
    entry.kind === "group" && entry.items.length === 1
      ? { kind: "one", item: entry.items[0] }
      : entry,
  )
}

/**
 * The first few names, then "and N more": `names(["A", "B", "C", "D", "E"], 3)`
 * → `{ shown: ["A", "B", "C"], more: 2 }`. With exactly one more than fits, it
 * shows them all ("A, B, C och D" reads better than "A, B, C och 1 till").
 */
export function shortList<T>(all: T[], max = 3): { shown: T[]; more: number } {
  if (all.length <= max + 1) return { shown: all, more: 0 }
  return { shown: all.slice(0, max), more: all.length - max }
}
