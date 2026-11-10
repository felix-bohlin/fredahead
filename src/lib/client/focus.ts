/**
 * Keeping keyboard and screen-reader users where they were.
 *
 * SvelteKit moves focus to <body> after every successful enhanced form
 * submit (and update() can't opt out), and deleting something removes the
 * element that had focus. `rememberFocus()` takes a note before the submit
 * and `restore()` puts focus back: on the same element if it's still there,
 * otherwise on the next item of the same list, the previous one, or the
 * list itself, so a long thread or feed doesn't send them back to the top.
 */

const ITEM = "li, article"

function focusable(element: HTMLElement) {
  // Items (an <li>, an <article>) aren't focusable by default.
  if (element.tabIndex < 0 && !element.hasAttribute("tabindex"))
    element.setAttribute("tabindex", "-1")
  element.focus({ preventScroll: false })
}

export function rememberFocus(): { restore: () => void } {
  const active = document.activeElement
  const before =
    active instanceof HTMLElement && active !== document.body ? active : null
  const item = before?.closest<HTMLElement>(ITEM) ?? null
  const fallbacks = [
    item?.nextElementSibling,
    item?.previousElementSibling,
    item?.parentElement,
  ].filter((element): element is HTMLElement => element instanceof HTMLElement)
  return {
    restore() {
      if (before?.isConnected) {
        before.focus({ preventScroll: true })
        return
      }
      const target = fallbacks.find((element) => element.isConnected)
      if (target) focusable(target)
    },
  }
}

/** After a failed submit: the first field that says it's wrong (its name carries the message). */
export function focusFirstInvalid(form: HTMLFormElement): boolean {
  const field =
    form.querySelector<HTMLElement>('[aria-invalid="true"]') ??
    form.querySelector<HTMLElement>(":invalid")
  field?.focus()
  return Boolean(field)
}
