/**
 * A drawer closes on a tap outside as the finger lifts, and the tap's click
 * then lands on whatever was underneath it: a link is followed, a reaction
 * pressed. This swallows that one click. Use it as the drawer's `oncancel`:
 * "cancel" is the dismissal itself (a tap outside, or Escape), and comes
 * before the click.
 */

/** How long after a release its click may still arrive. */
export const CLICK_WINDOW_MS = 400

export function swallowClickThrough() {
  const swallow = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener("click", swallow, { capture: true, once: true })
  setTimeout(
    () => window.removeEventListener("click", swallow, true),
    CLICK_WINDOW_MS,
  )
}
