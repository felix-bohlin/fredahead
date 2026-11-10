/**
 * Confirmations ("Sparat!") are OPUI toasts, not inline callouts (user's
 * call). Errors stay inline, next to what needs fixing.
 */
import type { SubmitFunction } from "$app/forms"
import { invalidateAll } from "$app/navigation"
import { toast } from "opui-css/svelte"

export function confirmToast(message: string) {
  toast.success(message)
}

/**
 * `use:enhance` that shows a success toast once the action succeeded (or
 * redirected), after the page has updated. With `confirm`, it asks first.
 * (enhance ignores preventDefault() from an onsubmit handler, so asking
 * has to happen here, through cancel().)
 */
export function withToast(
  message: () => string,
  options: { reset?: boolean; confirm?: () => string } = {},
): SubmitFunction {
  return ({ cancel }) => {
    if (options.confirm && !window.confirm(options.confirm())) {
      cancel()
      return
    }
    return async ({ result, update, formElement }) => {
      const here = location.pathname + location.search
      if (result.type === "redirect" && samePage(result.location, here)) {
        // Redirected back to this page: refresh in place, keep the scroll.
        await invalidateAll()
        if (options.reset ?? true) formElement.reset()
      } else {
        await update({ reset: options.reset ?? true })
      }
      if (result.type === "success" || result.type === "redirect")
        confirmToast(message())
    }
  }
}

function samePage(target: string, here: string) {
  const url = new URL(target, location.href)
  return url.origin === location.origin && url.pathname + url.search === here
}
