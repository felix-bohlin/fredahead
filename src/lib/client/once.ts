/**
 * `use:enhance` that sends a form once at a time. On a slow connection a
 * second press on "Skicka" (or Enter) used to post the same thing twice,
 * because nothing showed that the first press was on its way. Until the
 * answer is back and the page has updated, further submits are dropped and
 * the submit buttons are dimmed. If the answer takes a moment, the button
 * that sent it (or the first one, for Enter) also spins: OPUI draws a
 * spinner on anything aria-busy. Not at once, so a quick send doesn't flicker.
 *
 * Wraps another submit function, or SvelteKit's default update when there is
 * none. Without JavaScript nothing changes.
 */
import type { SubmitFunction } from "$app/forms"

const sending = new WeakSet<HTMLFormElement>()
const spinners = new WeakMap<HTMLFormElement, ReturnType<typeof setTimeout>>()
/** How long a send may take before its button spins. */
const SPIN_AFTER_MS = 200

function submitButtons(form: HTMLFormElement) {
  return [...form.elements].filter(
    (element): element is HTMLButtonElement =>
      element instanceof HTMLButtonElement && element.type === "submit",
  )
}

function hold(form: HTMLFormElement, submitter: HTMLElement | null) {
  sending.add(form)
  form.dataset.sending = ""
  const buttons = submitButtons(form)
  // aria-disabled, not disabled: the button keeps the keyboard focus, and
  // Svelte stays the only one writing `disabled`.
  for (const button of buttons) button.setAttribute("aria-disabled", "true")
  const spinning =
    submitter instanceof HTMLButtonElement ? submitter : buttons[0]
  if (spinning)
    spinners.set(
      form,
      setTimeout(
        () => spinning.setAttribute("aria-busy", "true"),
        SPIN_AFTER_MS,
      ),
    )
}

function release(form: HTMLFormElement) {
  sending.delete(form)
  delete form.dataset.sending
  clearTimeout(spinners.get(form))
  spinners.delete(form)
  for (const button of submitButtons(form)) {
    button.removeAttribute("aria-disabled")
    button.removeAttribute("aria-busy")
  }
}

export function once(submit?: SubmitFunction): SubmitFunction {
  return async (input) => {
    const form = input.formElement
    if (sending.has(form)) {
      input.cancel()
      return
    }
    hold(form, input.submitter)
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
