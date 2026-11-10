/**
 * The shoutbox's shared state. The side column, the drawer and the /shouts
 * page all show the same list; whichever is open keeps it fresh (one loop,
 * however many are open), and only while the tab is visible.
 */
import {
  hasNewShouts,
  SHOUT_POLL_MS,
  type ShoutView,
} from "#lib/domain/shouts.ts"

const SEEN_KEY = "fh-shouts-seen"

function readSeen(): number | null {
  try {
    return Number(localStorage.getItem(SEEN_KEY)) || null
  } catch {
    return null
  }
}

class Shoutbox {
  shouts = $state<ShoutView[]>([])
  loaded = $state(false)
  /** The newest shout this browser has shown (for the button's dot). */
  seen = $state<number | null>(null)
  #open = 0
  #timer: ReturnType<typeof setTimeout> | undefined

  get last() {
    return this.shouts.at(-1)?.id ?? null
  }

  /** Is there something newer than what this browser has shown? */
  hasNew(head: number | null) {
    return hasNewShouts(head, this.seen ?? readSeen())
  }

  /** A view starts showing the shoutbox; returns its "stop showing". */
  show(initial?: ShoutView[]) {
    if (initial) this.#replace(initial)
    this.#open += 1
    if (this.#open === 1) {
      document.addEventListener("visibilitychange", this.#onVisibility)
      void this.refresh(!initial)
    }
    return () => {
      this.#open -= 1
      if (this.#open > 0) return
      clearTimeout(this.#timer)
      document.removeEventListener("visibilitychange", this.#onVisibility)
    }
  }

  /** Fetch now: everything (`full`) or what's new since the last shout. */
  async refresh(full = false) {
    clearTimeout(this.#timer)
    const after = full ? null : this.last
    try {
      const response = await fetch(
        after ? `/api/shouts?after=${after}` : "/api/shouts",
        { headers: { accept: "application/json" } },
      )
      if (response.ok) {
        const data = (await response.json()) as {
          shouts: ShoutView[]
          complete: boolean
        }
        if (data.complete) this.#replace(data.shouts)
        else if (data.shouts.length)
          this.#replace([...this.shouts, ...data.shouts])
        this.loaded = true
      }
    } catch {
      // Offline for a moment; the next tick tries again.
    }
    this.#schedule()
  }

  /** Drop a shout right away (it's gone on the server already). */
  remove(id: number) {
    this.shouts = this.shouts.filter((shout) => shout.id !== id)
  }

  #replace(list: ShoutView[]) {
    this.shouts = list
    this.loaded = true
    this.#markSeen()
  }

  #markSeen() {
    // Only ever called with the list on screen.
    const last = this.last
    if (last === null) return
    this.seen = last
    try {
      localStorage.setItem(SEEN_KEY, String(last))
    } catch {
      // Private mode: the dot just shows a bit more often.
    }
  }

  #onVisibility = () => {
    clearTimeout(this.#timer)
    if (document.visibilityState === "visible") void this.refresh()
  }

  #schedule() {
    clearTimeout(this.#timer)
    if (!this.#open || document.visibilityState !== "visible") return
    this.#timer = setTimeout(() => void this.refresh(), SHOUT_POLL_MS)
  }
}

export const shoutbox = new Shoutbox()
