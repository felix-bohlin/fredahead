<script lang="ts">
  import { Button } from "opui-css/svelte"
  import { getPopoverContext } from "./context.svelte.ts"
  import type { PopoverHeaderProps as Props } from "./types.svelte.ts"

  let { class: className, closeLabel, children, closeIcon, ...rest }: Props = $props()

  const popover = getPopoverContext()
  const closePath =
    "M26.29 4.293a1 1 0 1 1 1.414 1.414L17.413 16l10.291 10.29a1 1 0 1 1-1.414 1.414L16 17.413L5.707 27.704a1 1 0 0 1-1.414-1.414L14.585 16L4.293 5.707a1 1 0 0 1 1.414-1.414L16 14.584z"
</script>

<div class={["ui-header", className]} {...rest}>
  {@render children?.()}{#if closeLabel}
    <Button aria-label={closeLabel} command="hide-popover" commandfor={popover?.id} round size="small">
      {#if closeIcon}
        {@render closeIcon()}
      {:else}
        <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
          <path fill="currentColor" d={closePath} />
        </svg>
      {/if}
    </Button>
  {/if}
</div>
