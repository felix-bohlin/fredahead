<!--
  The "who reacted?" drawer: one for the whole app (in the app shell), opened
  by any reaction bar through the shared `reactors` state.
-->
<script lang="ts">
  import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "opui-css/svelte"
  import { afterNavigate } from "$app/navigation"
  import { CLICK_WINDOW_MS } from "#lib/client/long-press.ts"
  import { reactors } from "#lib/client/reactors.svelte.ts"
  import ReactorList from "#lib/components/ReactorList.svelte"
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

  // A tap outside closes the drawer as the finger lifts, and the tap's click
  // then lands on whatever is underneath (a link, a reaction): swallow it.
  // "cancel" is the dismissal itself (also Escape), before that click.
  function dismissed() {
    const swallow = (event: MouseEvent) => {
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener("click", swallow, { capture: true, once: true })
    setTimeout(() => window.removeEventListener("click", swallow, true), CLICK_WINDOW_MS)
  }
</script>

<!-- While the opening press is still down, only Escape and the button close it. -->
<Drawer
  id={ID}
  side="block-end"
  class="fh-reactors-drawer"
  scrollLock
  closedby={reactors.held ? "closerequest" : "any"}
  oncancel={dismissed}
  onclose={() => reactors.close()}
>
  <DrawerHeader closeLabel={m.close()}>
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
      <p class="fh-muted" aria-busy="true">{m.loading()}</p>
    {/if}
  </DrawerContent>
</Drawer>
