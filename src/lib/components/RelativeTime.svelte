<!--
  "för 5 min sen". OPUI has no relative-time element (none planned), so this
  is Fredahead's. Renders with the server's clock (no hydration mismatch),
  then ticks every minute in the browser.
-->
<script lang="ts">
  import { onMount } from "svelte"
  import { relativeTime } from "#lib/domain/relative-time.ts"
  import { formatDate } from "#lib/format.ts"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { time, now: serverNow }: { time: number; now: number } = $props()
  // The server's clock until mounted (matching markup), then the browser's.
  let tick = $state<number | null>(null)
  const now = $derived(tick ?? serverNow)

  onMount(() => {
    tick = Date.now()
    const timer = setInterval(() => (tick = Date.now()), 60_000)
    return () => clearInterval(timer)
  })
</script>

<time datetime={new Date(time).toISOString()} title={formatDate(time, getLocale())}>
  {relativeTime(time, now, getLocale())}
</time>
