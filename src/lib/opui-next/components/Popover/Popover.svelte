<!-- Backported from felix-bohlin/ui#445, minus the dev warnings. -->
<script lang="ts">
  import { setPopoverContext } from "./context.svelte.ts"
  import type { Props } from "./types.svelte.ts"

  let { align, class: className, closeOnNavigate, id, popover = "auto", side, children, ...rest }: Props = $props()

  const uid = $props.id()
  const titleId = $derived(`${id || `popover-${uid}`}-title`)
  // Named by its PopoverTitle, unless the caller names it.
  const labelledBy = $derived(rest["aria-label"] || rest["aria-labelledby"] ? undefined : titleId)
  setPopoverContext({
    get id() {
      return id
    },
    get titleId() {
      return labelledBy
    },
  })
</script>

<div
  aria-labelledby={labelledBy}
  class={["ui-popover", { "ui-align-end": align === "end" }, side && side !== "block-end" && `ui-${side}`, className]}
  data-close-on-navigate={closeOnNavigate ? "" : undefined}
  {id}
  popover={popover === "auto" ? "" : popover}
  role="dialog"
  {...rest}
>
  {@render children?.()}
</div>
