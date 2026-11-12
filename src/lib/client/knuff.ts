/**
 * Feeling a Knuff (domain/messages.ts): the chat shakes once per Knuff (not
 * with reduced motion) and phones that can, buzz. Remembered per chat for
 * the tab's session, so a refresh or coming back doesn't shake again.
 */
const KEY = "fh-knuff:"

/** True if this Knuff is new here (and was felt). */
export function feelKnuff(chat: string, at: number, target: Element | null) {
  try {
    if (Number(sessionStorage.getItem(KEY + chat)) >= at) return false
    sessionStorage.setItem(KEY + chat, String(at))
  } catch {
    // No storage (private mode): shake anyway, at worst twice.
  }
  if (target && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    target.classList.remove("fh-knuffed")
    // Restart the animation if a second Knuff lands mid-shake.
    void (target as HTMLElement).offsetWidth
    target.classList.add("fh-knuffed")
    target.addEventListener(
      "animationend",
      () => target.classList.remove("fh-knuffed"),
      { once: true },
    )
  }
  navigator.vibrate?.([120, 60, 120])
  return true
}
