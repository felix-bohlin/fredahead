<!--
  The "who reacted?" drawer: one for the whole app (in the app shell), opened
  by any reaction bar through the shared `reactors` state.
-->
<script lang="ts">
  import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "opui-css/svelte"
  import { afterNavigate } from "$app/navigation"
  import { swallowClickThrough } from "#lib/client/click-through.ts"
  import { reactors } from "#lib/client/reactors.svelte.ts"
  import ReactorList from "#lib/components/ReactorList.svelte"
  import SkeletonRows from "#lib/components/SkeletonRows.svelte"
  import { m } from "#lib/paraglide/messages.js"

  const ID = "fh-reactors-drawer"
  const dialog = () => {
    const element = document.getElementById(ID)
    return element instanceof HTMLDialogElement ? element : null
  }

  $effect(() => {
    if (reactors.subjectId === null) return
    const drawer = dialog()
    if (drawer && !drawer.open) drawer.showModal()
  })
  // Following a name in the list leaves the drawer behind.
  afterNavigate(() => dialog()?.close())
</script>

<!-- While the opening press is still down, only Escape and the button close it. -->
<Drawer
  id={ID}
  side="block-end"
  class="fh-reactors-drawer"
  scrollLock
  closedby={reactors.held ? "closerequest" : "any"}
  oncancel={swallowClickThrough}
  onclose={() => reactors.close()}
>
  <DrawerHeader closeButton closeLabel={m.close()}>
    <DrawerTitle>{m.reactions_title()}</DrawerTitle>
  </DrawerHeader>
  <DrawerContent>
    {#if reactors.failed}
      <p role="alert">
        {m.reactions_failed()}
        {#if reactors.subjectId !== null}<a href="/s/{reactors.subjectId}/reactions">{m.reactions_open_page()}</a>{/if}
      </p>
    {:else if reactors.groups}
      <ReactorList groups={reactors.groups} heading="h3" />
    {:else}
      <SkeletonRows />
    {/if}
  </DrawerContent>
</Drawer>
