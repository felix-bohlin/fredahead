/**
 * The one polling loop: keeps the unread badge and "new in the feed" fresh.
 * Pauses while the tab is hidden, polls right away when it comes back, and
 * backs off when nothing changes (domain/pulse.ts).
 */
import { nextPulseDelay } from "#lib/domain/pulse.ts"

type PulseData = {
  unread: number
  pmUnread: number
  head: number | null
  shoutHead: number | null
  minMs: number
}

/** The installed app's icon badge (a no-op where it isn't supported). */
function badge(count: number) {
  if (!("setAppBadge" in navigator)) return
  void (count ? navigator.setAppBadge(count) : navigator.clearAppBadge()).catch(
    () => {},
  )
}

class Pulse {
  unread = $state(0)
  pmUnread = $state(0)
  head = $state<number | null>(null)
  shoutHead = $state<number | null>(null)
  /** True once started in the browser; before that (and on the server) use the page's data. */
  live = $state(false)
  #timer: ReturnType<typeof setTimeout> | undefined
  #unchanged = 0
  #minMs = 0
  #started = false

  start(initial: PulseData) {
    this.#apply(initial)
    this.live = true
    if (this.#started) return
    this.#started = true
    document.addEventListener("visibilitychange", this.#onVisibility)
    this.#schedule()
  }

  stop() {
    this.#started = false
    badge(0)
    clearTimeout(this.#timer)
    document.removeEventListener("visibilitychange", this.#onVisibility)
  }

  /** Poll now (e.g. after reading notifications). */
  async refresh() {
    clearTimeout(this.#timer)
    await this.#poll()
  }

  #onVisibility = () => {
    clearTimeout(this.#timer)
    if (document.visibilityState === "visible") void this.#poll()
  }

  #apply(data: PulseData) {
    const changed =
      data.unread !== this.unread ||
      data.pmUnread !== this.pmUnread ||
      data.head !== this.head ||
      data.shoutHead !== this.shoutHead
    this.#unchanged = changed ? 0 : this.#unchanged + 1
    if (changed || !this.live) badge(data.unread + data.pmUnread)
    this.unread = data.unread
    this.pmUnread = data.pmUnread
    this.head = data.head
    this.shoutHead = data.shoutHead
    this.#minMs = data.minMs
  }

  #schedule() {
    clearTimeout(this.#timer)
    if (!this.#started || document.visibilityState !== "visible") return
    const delay = nextPulseDelay({
      unchanged: this.#unchanged,
      serverMinMs: this.#minMs,
    })
    this.#timer = setTimeout(() => void this.#poll(), delay)
  }

  async #poll() {
    try {
      const response = await fetch("/api/pulse", {
        headers: { accept: "application/json" },
      })
      // Logged out somewhere else: stop asking.
      if (response.status === 401) return this.stop()
      if (response.ok) this.#apply((await response.json()) as PulseData)
    } catch {
      // Offline for a moment; try again on the next tick.
    }
    this.#schedule()
  }
}

export const pulse = new Pulse()
