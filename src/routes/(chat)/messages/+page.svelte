<!--
  The chat view with no conversation open: the inbox is beside this, so the
  pane just invites you to pick one or start one. (On a phone only the inbox
  shows.)
-->
<script lang="ts">
  import { Button } from "opui-css/svelte"
  import { NEW_CHAT_ID, newChat } from "#lib/client/chat.svelte.ts"
  import Icon from "#lib/components/Icon.svelte"
  import EmptyState from "#lib/opui-next/components/EmptyState/EmptyState.svelte"
  import { m } from "#lib/paraglide/messages.js"
</script>

<svelte:head>
  <title>{m.messages_title()} · {m.site_name()}</title>
</svelte:head>

<div class="fh-chat-welcome">
  <EmptyState label={m.chat_pick()} description={m.chat_pick_hint()}>
    {#snippet icon()}💬{/snippet}
    {#snippet actions()}
      <Button type="button" variant="filled" color="primary" command="show-modal" commandfor={NEW_CHAT_ID} onclick={() => newChat.prepare("person")}>
        <Icon name="add" /><span class="ui-text">{m.messages_new()}</span>
      </Button>
      <Button type="button" variant="outlined" command="show-modal" commandfor={NEW_CHAT_ID} onclick={() => newChat.prepare("group")}>
        <Icon name="people" /><span class="ui-text">{m.group_new_link()}</span>
      </Button>
    {/snippet}
  </EmptyState>
</div>
