/**
 * Pull to refresh for the installed app, which has none of its own (iPhone,
 * and Android's standalone apps): drag down at the very top of the page and
 * the indicator (Fredde) follows; let go past the line and it spins while
 * the page's data reloads. Touch only, and never from inside something that
 * scrolls or sits on top (a chat thread, a sheet, a menu).
 */
const READY_PX = 70
const MAX_PX = 110

export function pullToRefresh(
  indicator: HTMLElement,
  refresh: () => Promise<unknown>,
): () => void {
  let startY: number | null = null
  let pulled = 0
  let busy = false

  // :popover-open is newer than the rest (Safari 17): without it, dialogs only.
  function onTop() {
    try {
      return document.querySelector("dialog[open], :popover-open") !== null
    } catch {
      return document.querySelector("dialog[open]") !== null
    }
  }

  // A box that has scrolled down would scroll back up first.
  function inScrolledBox(target: EventTarget | null) {
    for (
      let element = target instanceof Element ? target : null;
      element && element !== document.body;
      element = element.parentElement
    )
      if (element.scrollTop > 0) return true
    return false
  }

  function reset() {
    startY = null
    pulled = 0
    delete indicator.dataset.state
    indicator.style.removeProperty("--fh-pull")
  }

  function onstart(event: TouchEvent) {
    if (busy || event.touches.length !== 1 || window.scrollY > 0) return
    if (onTop() || inScrolledBox(event.target)) return
    startY = event.touches[0].clientY
  }

  function onmove(event: TouchEvent) {
    if (startY === null) return
    if (window.scrollY > 0) return reset()
    pulled = Math.max(0, event.touches[0].clientY - startY)
    indicator.style.setProperty("--fh-pull", String(Math.min(pulled, MAX_PX)))
    indicator.dataset.state = pulled >= READY_PX ? "ready" : "pulling"
  }

  async function onend() {
    if (startY === null) return
    if (pulled < READY_PX) return reset()
    startY = null
    busy = true
    indicator.dataset.state = "refreshing"
    try {
      await refresh()
    } finally {
      busy = false
      reset()
    }
  }

  const options = { passive: true }
  document.addEventListener("touchstart", onstart, options)
  document.addEventListener("touchmove", onmove, options)
  document.addEventListener("touchend", onend, options)
  document.addEventListener("touchcancel", reset, options)
  return () => {
    document.removeEventListener("touchstart", onstart)
    document.removeEventListener("touchmove", onmove)
    document.removeEventListener("touchend", onend)
    document.removeEventListener("touchcancel", reset)
  }
}
