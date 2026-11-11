<script lang="ts">
  import { getPopoverContext } from "./context.svelte.ts"
  import type { PopoverTitleProps as Props } from "./types.svelte.ts"

  let { class: className, id, children, ...rest }: Props = $props()

  const popover = getPopoverContext()
</script>

<h2 class={className} id={popover?.titleId ?? id} {...rest}>
  {@render children?.()}
</h2>
