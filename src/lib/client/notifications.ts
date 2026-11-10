import { pulse } from "#lib/client/pulse.svelte.ts"

/**
 * Marks read what the reader was shown (up to its newest, not what arrived
 * since), through the notifications page's action, then updates the badge.
 */
export async function markNotificationsRead(upTo: number) {
  const form = new FormData()
  form.set("upTo", String(upTo))
  await fetch("/notifications?/read", {
    method: "POST",
    body: form,
    headers: { "x-sveltekit-action": "true" },
  })
  await pulse.refresh()
}
