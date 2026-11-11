<script lang="ts">
  import type { PopoverFooterProps as Props } from "./types.svelte.ts"

  let { align, class: className, children, ...rest }: Props = $props()
</script>

<div class={["ui-footer", align && align !== "end" && `ui-align-${align}`, className]} {...rest}>
  {@render children?.()}
</div>
