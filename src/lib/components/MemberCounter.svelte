<!--
  The member counter in the header: "00052 FREDAHEADARE" as odometer
  digits, like the old portals' huge member counts (ours is cosier). When
  someone has joined since this browser last looked, the digits roll up
  from the old number. Without JavaScript they just show the number.
-->
<script lang="ts">
  import { onMount } from "svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { count, class: className = "" }: { count: number; class?: string } = $props()

  const SEEN_KEY = "fh-members-seen"
  const DIGITS = 5

  // What the wheels show; starts at the real count (server render).
  let shown = $state<number | null>(null)
  const value = $derived(shown ?? count)
  const digits = $derived(String(Math.min(value, 10 ** DIGITS - 1)).padStart(DIGITS, "0").split("").map(Number))

  function remember(n: number) {
    try {
      localStorage.setItem(SEEN_KEY, String(n))
    } catch {
      // Private mode and the like: it just won't roll next time.
    }
  }

  onMount(() => {
    let seen: number | null = null
    try {
      seen = Number(localStorage.getItem(SEEN_KEY)) || null
    } catch {
      seen = null
    }
    if (seen !== null && seen < count && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // Jump back to the old number, then let the wheels roll to the new one.
      shown = seen
      requestAnimationFrame(() => requestAnimationFrame(() => (shown = null)))
    }
    remember(count)
  })

  // A newer count while the page is open (the ticker brings it): roll on.
  $effect(() => {
    if (shown === null) remember(count)
  })
</script>

<span class={["fh-counter", className]}>
  <span class="fh-counter-digits" aria-hidden="true">
    {#each digits as digit, i (i)}
      <span class="fh-counter-wheel"><span class="fh-counter-strip" style:--fh-digit={digit}>0123456789</span></span>
    {/each}
  </span>
  <span class="fh-counter-label" aria-hidden="true">{m.counter_label()}</span>
  <span class="ui-sr-only">{m.counter_text({ count })}</span>
</span>
