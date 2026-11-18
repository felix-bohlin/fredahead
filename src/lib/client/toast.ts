/**
 * Confirmations ("Sparat!") are OPUI toasts, not inline callouts (user's
 * call). Errors stay inline, next to what needs fixing.
 */
import type { SubmitFunction } from "$app/forms"
import { tick } from "svelte"
import { invalidateAll } from "$app/navigation"
import { focusFirstInvalid, rememberFocus } from "./focus.ts"
import { toast } from "opui-css/svelte"
import { once } from "./once.ts"
import type { ToasterElement } from "opui-css/elements/toaster.js"

let current: HTMLLIElement | null = null

/**
 * One confirmation at a time: a new one replaces the last, so a burst of
 * saves can't stack toasts up over the page (OPUI's Toaster has no limit).
 */
export function confirmToast(message: string) {
  const toaster = document.querySelector<ToasterElement>("opui-toaster")
  if (current?.isConnected && toaster) void toaster.dismiss(current)
  current = toast.success(message)
}

/**
 * `use:enhance` that shows a success toast once the action succeeded (or
 * redirected), after the page has updated. With `confirm`, it asks first.
 * One submit at a time (client/once.ts).
 * (enhance ignores preventDefault() from an onsubmit handler, so asking
 * has to happen here, through cancel().)
 */
export function withToast(
  message: () => string,
  options: {
    reset?: boolean
    confirm?: () => string
    /** Where focus goes afterwards, if not back where it was. */
    focus?: (form: HTMLFormElement) => HTMLElement | null | undefined
    /** Runs once the action succeeded, before the toast. */
    onsuccess?: () => void
  } = {},
): SubmitFunction {
  return once(({ cancel }) => {
    if (options.confirm && !window.confirm(options.confirm())) {
      cancel()
      return
    }
    // SvelteKit sends focus to <body> after a successful submit: keep it.
    const focus = rememberFocus()
    return async ({ result, update, formElement }) => {
      const here = location.pathname + location.search
      if (result.type === "redirect" && samePage(result.location, here)) {
        // Redirected back to this page: refresh in place, keep the scroll.
        await invalidateAll()
        if (options.reset ?? true) formElement.reset()
      } else {
        await update({ reset: options.reset ?? true })
      }
      if (result.type === "success" || result.type === "redirect") {
        options.onsuccess?.()
        confirmToast(message())
        const target = options.focus?.(formElement)
        if (target?.isConnected) target.focus()
        else focus.restore()
      } else if (result.type === "failure") {
        await tick()
        if (!focusFirstInvalid(formElement)) focus.restore()
      }
    }
  })
}

/**
 * `use:enhance` for forms without a confirmation toast (sending a chat
 * message, posting): focus stays put, or goes to `focus(form)` (e.g. back
 * into the text field); after a failure, to the field that's wrong.
 * One submit at a time (client/once.ts).
 */
export function keepFocus(
  options: {
    reset?: boolean
    focus?: (form: HTMLFormElement) => HTMLElement | null | undefined
  } = {},
): SubmitFunction {
  return once(() => {
    const focus = rememberFocus()
    return async ({ result, update, formElement }) => {
      await update({ reset: options.reset ?? true })
      await tick()
      if (result.type === "failure") {
        if (!focusFirstInvalid(formElement)) focus.restore()
        return
      }
      const target = options.focus?.(formElement)
      if (target?.isConnected) target.focus()
      else focus.restore()
    }
  })
}

function samePage(target: string, here: string) {
  const url = new URL(target, location.href)
  return url.origin === location.origin && url.pathname + url.search === here
}
