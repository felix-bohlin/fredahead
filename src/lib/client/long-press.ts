/**
 * Press and hold: an attachment for a container that calls back when one of
 * its `selector` elements is held for half a second, or gets a context menu
 * (right click, the menu key, and Android's own long press).
 *
 * A held press still ends with a release, and usually a click. The click is
 * swallowed here, so holding a button never also presses it. `released`
 * settles once the pointer is up, for callers that open something the
 * release itself could dismiss (a dialog that closes on an outside tap).
 */
import type { Attachment } from "svelte/attachments"

export const LONG_PRESS_MS = 500
/** A finger wobbles; moving further than this is a scroll, not a hold. */
const SLOP_PX = 10
/** How long after a release its click may still arrive. */
export const CLICK_WINDOW_MS = 400

const RELEASE_EVENTS = [
  "pointerup",
  "pointercancel",
  "touchend",
  "touchcancel",
  "mouseup",
] as const

export function longPress(
  selector: string,
  onLongPress: (target: HTMLElement, released: Promise<void>) => void,
): Attachment<HTMLElement> {
  return (node) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let start: { x: number; y: number } | null = null
    /** Settles `released` for the press in progress; undefined when no pointer is down. */
    let release: (() => void) | undefined
    let released = Promise.resolve()
    /** The hold fired: the click that follows the release isn't a press. */
    let swallow = false

    const targetOf = (event: Event) => {
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(selector)
          : null
      return target && node.contains(target) ? target : null
    }
    const cancel = () => {
      clearTimeout(timer)
      timer = undefined
      start = null
    }

    const down = (event: PointerEvent) => {
      cancel()
      swallow = false
      const target = targetOf(event)
      if (!target) return
      released = new Promise((resolve) => (release = resolve))
      // Only the main button (or a finger) holds; a right click is a context menu.
      if (event.button !== 0 || !event.isPrimary) return
      start = { x: event.clientX, y: event.clientY }
      timer = setTimeout(() => {
        cancel()
        swallow = true
        if (event.pointerType === "touch") navigator.vibrate?.(10)
        onLongPress(target, released)
      }, LONG_PRESS_MS)
    }
    const move = (event: PointerEvent) => {
      if (!start) return
      if (
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > SLOP_PX
      )
        cancel()
    }
    const up = () => {
      cancel()
      if (!release) return
      release()
      release = undefined
      // No click comes after some releases (Android's long press): don't
      // let the flag eat a later, unrelated one.
      if (swallow) setTimeout(() => (swallow = false), CLICK_WINDOW_MS)
    }
    const menu = (event: MouseEvent) => {
      const target = targetOf(event)
      if (!target) return
      event.preventDefault()
      // Android reports a long press as a context menu too: one is enough.
      if (swallow) return
      const held = timer !== undefined
      cancel()
      swallow = held
      onLongPress(target, released)
    }
    const click = (event: MouseEvent) => {
      if (!swallow) return
      swallow = false
      event.preventDefault()
      event.stopPropagation()
    }

    node.addEventListener("pointerdown", down)
    node.addEventListener("pointermove", move)
    node.addEventListener("contextmenu", menu)
    node.addEventListener("click", click, true)
    // On the window: whatever opened may have made the page inert, and the
    // release then lands somewhere else.
    for (const type of RELEASE_EVENTS) window.addEventListener(type, up, true)
    return () => {
      cancel()
      node.removeEventListener("pointerdown", down)
      node.removeEventListener("pointermove", move)
      node.removeEventListener("contextmenu", menu)
      node.removeEventListener("click", click, true)
      for (const type of RELEASE_EVENTS)
        window.removeEventListener(type, up, true)
    }
  }
}
