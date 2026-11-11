<script lang="ts">
  import type { PopoverContentProps as Props } from "./types.svelte.ts"

  let { class: className, children, ...rest }: Props = $props()
</script>

<div class={["ui-content", className]} {...rest}>
  {@render children?.()}
</div>
