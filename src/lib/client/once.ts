/**
 * `use:enhance` that sends a form once at a time. On a slow connection a
 * second press on "Skicka" (or Enter) used to post the same thing twice,
 * because nothing showed that the first press was on its way. Until the
 * answer is back and the page has updated, further submits are dropped and
 * the submit buttons are dimmed.
 *
 * Wraps another submit function, or SvelteKit's default update when there is
 * none. Without JavaScript nothing changes.
 */
import type { SubmitFunction } from "$app/forms"

const sending = new WeakSet<HTMLFormElement>()

function submitButtons(form: HTMLFormElement) {
  return [...form.elements].filter(
    (element): element is HTMLButtonElement =>
      element instanceof HTMLButtonElement && element.type === "submit",
  )
}

function hold(form: HTMLFormElement) {
  sending.add(form)
  form.dataset.sending = ""
  // aria-disabled, not disabled: the button keeps the keyboard focus, and
  // Svelte stays the only one writing `disabled`.
  for (const button of submitButtons(form))
    button.setAttribute("aria-disabled", "true")
}

function release(form: HTMLFormElement) {
  sending.delete(form)
  delete form.dataset.sending
  for (const button of submitButtons(form))
    button.removeAttribute("aria-disabled")
}

export function once(submit?: SubmitFunction): SubmitFunction {
  return async (input) => {
    const form = input.formElement
    if (sending.has(form)) {
      input.cancel()
      return
    }
    hold(form)
    let cancelled = false
    let after: Awaited<ReturnType<SubmitFunction>>
    try {
      after = await submit?.({
        ...input,
        cancel() {
          cancelled = true
          input.cancel()
        },
      })
    } catch (error) {
      release(form)
      throw error
    }
    if (cancelled) {
      release(form)
      return
    }
    return async (result) => {
      try {
        if (after) await after(result)
        else await result.update()
      } finally {
        release(form)
      }
    }
  }
}
