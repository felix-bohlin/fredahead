<!--
  Empty state: what's missing and what to do about it, instead of a bare
  "nothing here". Upstream-shaped for Open Props UI (felix-bohlin/ui#441).
-->
<script lang="ts">
  import type { Props } from "./types.svelte"

  let {
    title,
    description,
    titleAs = "p",
    dense = false,
    icon,
    actions,
    class: className,
    ...rest
  }: Props = $props()
</script>

<div class={["ui-empty-state", { "ui-dense": dense }, className]} {...rest}>
  {#if icon}
    <div class="ui-empty-state-icon" aria-hidden="true">{@render icon()}</div>
  {/if}
  <svelte:element this={titleAs} class="ui-empty-state-title">{title}</svelte:element>
  {#if description}
    <p class="ui-empty-state-description">{description}</p>
  {/if}
  {#if actions}
    <div class="ui-empty-state-actions">{@render actions()}</div>
  {/if}
</div>
