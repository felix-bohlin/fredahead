/**
 * A tap outside a `closedby="any"` dialog closes it. OPUI's Dialog and Drawer
 * leave that to the browser, and Safari (so every browser on an iPhone) has
 * no `closedby` yet: there a sheet only closed from its ✕ or Escape. Where
 * `closedby` is missing this does the same thing by hand.
 *
 * A tap on the backdrop is a click on the dialog itself, outside its box.
 * It goes through `requestClose()` where there is one, or a cancelable
 * "cancel" otherwise, so each drawer's `oncancel` (click-through.ts) still
 * runs and can still say no.
 */
export function installLightDismiss() {
  if ("closedBy" in HTMLDialogElement.prototype) return () => {}

  const onClick = (event: MouseEvent) => {
    const dialog = event.target
    if (!(dialog instanceof HTMLDialogElement) || !dialog.open) return
    if (!dialog.matches(":modal")) return
    if (dialog.getAttribute("closedby") !== "any") return
    const box = dialog.getBoundingClientRect()
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom
    if (inside) return
    if (typeof dialog.requestClose === "function") dialog.requestClose()
    else if (dialog.dispatchEvent(new Event("cancel", { cancelable: true })))
      dialog.close()
  }

  document.addEventListener("click", onClick)
  return () => document.removeEventListener("click", onClick)
}
