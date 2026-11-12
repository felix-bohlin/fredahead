<!--
  Skeleton: a placeholder shaped like the content that's loading. Always
  hidden from assistive tech: pair it with a visually hidden status
  ("Loading…"). Marking the region aria-busy would also draw OPUI's
  aria-busy spinner on it (see felix-bohlin/ui#443).
  The class works on its own too (e.g. behind lazy images).
  Upstream-shaped for Open Props UI (felix-bohlin/ui#441).
-->
<script lang="ts">
  import type { Props } from "./types.svelte"

  let { shape = "rect", lines = 1, class: className, ...rest }: Props = $props()
</script>

{#if shape === "text"}
  <span class={["ui-skeleton-lines", className]} aria-hidden="true" {...rest}>
    {#each Array.from({ length: Math.max(1, lines) }, (_, i) => i) as line (line)}
      <span class="ui-skeleton ui-text"></span>
    {/each}
  </span>
{:else}
  <span class={["ui-skeleton", shape === "circle" && "ui-circle", className]} aria-hidden="true" {...rest}></span>
{/if}
