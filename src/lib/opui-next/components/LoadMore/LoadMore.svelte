<!--
  Load more: a link to the next page that, given `onloadmore`, appends it in
  place instead. Cursor-based pages work as plain links without JavaScript.
  Upstream-shaped for Open Props UI (felix-bohlin/ui#441, "Pagination").
-->
<script lang="ts">
  import type { Props } from "./types.svelte"

  let {
    href,
    label,
    loadingLabel = label,
    status = "",
    onloadmore,
    class: className,
    ...rest
  }: Props = $props()

  let busy = $state(false)

  async function onclick(event: MouseEvent) {
    // Let new-tab and other modified clicks through.
    if (!onloadmore || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (busy) return
    busy = true
    try {
      await onloadmore(href)
    } finally {
      busy = false
    }
  }
</script>

<div class={["ui-load-more", className]} {...rest}>
  <a class="ui-button ui-outlined" {href} aria-busy={busy || undefined} aria-disabled={busy || undefined} {onclick}>
    {busy ? loadingLabel : label}
  </a>
  <span class="ui-sr-only" role="status">{busy ? loadingLabel : status}</span>
</div>
