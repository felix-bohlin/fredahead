/**
 * A tap outside a `closedby="any"` dialog closes it. OPUI's Dialog and Drawer
 * leave that to the browser, and Safari before 27.3 (so every browser on an
 * iPhone) has no `closedby`: there a sheet only closed from its ✕. Where
 * `closedby` is missing this does the same thing by hand.
 *
 * A tap on the backdrop is a click on the dialog itself, outside its box. It
 * has to start outside too: a drag from inside the sheet (selecting text)
 * that ends on the backdrop leaves it open, as `closedby` does. It closes
 * through `requestClose()` (Safari 18.4+), or a cancelable "cancel" before
 * that, so each drawer's `oncancel` (click-through.ts) still runs and can
 * still say no.
 */
export function installLightDismiss() {
  if ("closedBy" in HTMLDialogElement.prototype) return () => {}

  /** The open dialog whose backdrop the current press started on. */
  let pressedOutside: HTMLDialogElement | null = null

  const backdropOf = (event: MouseEvent) => {
    const dialog = event.target
    if (!(dialog instanceof HTMLDialogElement) || !dialog.open) return null
    if (!dialog.matches(":modal")) return null
    if (dialog.getAttribute("closedby") !== "any") return null
    const box = dialog.getBoundingClientRect()
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom
    return inside ? null : dialog
  }

  const onPointerDown = (event: PointerEvent) => {
    pressedOutside = backdropOf(event)
  }

  const onClick = (event: MouseEvent) => {
    const dialog = backdropOf(event)
    const started = pressedOutside
    pressedOutside = null
    if (!dialog || dialog !== started) return
    if (typeof dialog.requestClose === "function") dialog.requestClose()
    else if (dialog.dispatchEvent(new Event("cancel", { cancelable: true })))
      dialog.close()
  }

  document.addEventListener("pointerdown", onPointerDown, true)
  document.addEventListener("click", onClick)
  return () => {
    document.removeEventListener("pointerdown", onPointerDown, true)
    document.removeEventListener("click", onClick)
  }
}
