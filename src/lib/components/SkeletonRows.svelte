<!--
  Placeholder rows while a list loads: a face and two lines each (OPUI-next
  Skeleton), hidden from screen readers, which get "Laddar…" instead.
  `item` renders list items, for use inside a <ul>/<ol> (a Menu).
-->
<script lang="ts">
  import Skeleton from "#lib/opui-next/components/Skeleton/Skeleton.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { count = 3, item = false }: { count?: number; item?: boolean } = $props()
</script>

{#each Array.from({ length: count }, (_, i) => i) as row (row)}
  <svelte:element this={item ? "li" : "div"} class="fh-skeleton-row" aria-hidden="true">
    <Skeleton shape="circle" class="fh-skeleton-face" />
    <Skeleton shape="text" lines={2} />
  </svelte:element>
{/each}
<svelte:element this={item ? "li" : "p"} class="ui-sr-only" role="status">{m.loading()}</svelte:element>
