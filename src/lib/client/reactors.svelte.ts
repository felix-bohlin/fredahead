/**
 * "Who reacted?": the shared state behind the one drawer in the app shell.
 * Any reaction bar opens it for its subject (a long press or right click on
 * a pill); the names are fetched when it opens. Hovering a pill shows the
 * same names in a tooltip, from the same endpoint.
 */
import type { ReactionId } from "#lib/domain/reactions.ts"
import type { ReactorGroup } from "#lib/server/services/reactions.ts"

/** After the release, before an outside tap may close the drawer again. */
const SETTLE_MS = 100

/** Who reacted on a subject, one group per reaction, in catalog order. */
export async function fetchReactors(
  subjectId: number,
): Promise<ReactorGroup[]> {
  const response = await fetch(`/api/reactions/${subjectId}`)
  if (!response.ok) throw new Error(`reactions: ${response.status}`)
  const { groups } = (await response.json()) as { groups: ReactorGroup[] }
  return groups
}

class Reactors {
  /** The subject whose reactions are showing; null while closed. */
  subjectId = $state<number | null>(null)
  /** Null while loading. */
  groups = $state<ReactorGroup[] | null>(null)
  failed = $state(false)
  /**
   * The press that opened the drawer is still down. Its release lands outside
   * the drawer, which must not count as "tap outside to close".
   */
  held = $state(false)

  /**
   * Show who reacted on a subject, with the group for `first` (the pill that
   * was held) on top. `released` settles when the opening press is let go.
   */
  async open(
    subjectId: number,
    options: { first?: ReactionId; released?: Promise<void> } = {},
  ) {
    this.subjectId = subjectId
    this.groups = null
    this.failed = false
    if (options.released) {
      this.held = true
      void options.released.then(() =>
        setTimeout(() => (this.held = false), SETTLE_MS),
      )
    }
    try {
      const groups = await fetchReactors(subjectId)
      if (this.subjectId !== subjectId) return
      this.groups = [
        ...groups.filter((group) => group.id === options.first),
        ...groups.filter((group) => group.id !== options.first),
      ]
    } catch {
      if (this.subjectId === subjectId) this.failed = true
    }
  }

  close() {
    this.subjectId = null
    this.held = false
  }
}

export const reactors = new Reactors()
