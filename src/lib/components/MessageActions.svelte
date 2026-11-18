<!--
  What you can do with one chat message, in a bottom sheet: copy it, and
  delete it if it's yours. Opened by holding a bubble (or right-clicking it,
  or its ··· button for the keyboard), so there's no "Ta bort" under every
  bubble you've sent. Without JavaScript the bubbles keep their own delete.
-->
<script lang="ts" module>
  export const MESSAGE_ACTIONS_ID = "fh-message-actions"
  export type PickedMessage = { id: number; body: string; fromMe: boolean; time: string }
</script>

<script lang="ts">
  import { Button, Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { swallowClickThrough } from "#lib/client/click-through.ts"
  import { confirmToast, withToast } from "#lib/client/toast.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { picked }: { picked: PickedMessage | null } = $props()

  const close = () => (document.getElementById(MESSAGE_ACTIONS_ID) as HTMLDialogElement | null)?.close()

  async function copy() {
    if (!picked) return
    const text = picked.body
    close()
    try {
      await navigator.clipboard.writeText(text)
      confirmToast(m.copied())
    } catch {
      confirmToast(m.copy_failed())
    }
  }
</script>

<Drawer id={MESSAGE_ACTIONS_ID} side="block-end" class="fh-message-actions" oncancel={swallowClickThrough}>
  <DrawerHeader closeButton closeLabel={m.close()}>
    <DrawerTitle>{picked ? m.message_actions({ time: picked.time }) : ""}</DrawerTitle>
  </DrawerHeader>
  <DrawerContent>
    {#if picked}
      <blockquote class="fh-message-quote">{picked.body}</blockquote>
      <div class="ui-layout-column fh-message-action-list">
        <Button type="button" variant="outlined" onclick={copy}><span aria-hidden="true">📋</span> {m.message_copy()}</Button>
        {#if picked.fromMe}
          <form method="post" action="?/delete" use:enhance={withToast(m.thread_deleted, { confirm: m.thread_delete_confirm, onsuccess: close })}>
            <input type="hidden" name="id" value={picked.id} />
            <Button type="submit" variant="outlined" color="critical"><span aria-hidden="true">🗑️</span> {m.delete()}<span class="ui-sr-only"> {m.message_from_time({ time: picked.time })}</span></Button>
          </form>
        {/if}
      </div>
    {/if}
  </DrawerContent>
</Drawer>
