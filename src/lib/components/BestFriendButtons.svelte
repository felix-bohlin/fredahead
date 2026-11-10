<!-- The best-friend game on someone's profile (only between friends). -->
<script lang="ts">
  import { Button } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { withToast } from "#lib/client/toast.ts"
  import { m } from "#lib/paraglide/messages.js"

  let {
    name,
    bf,
  }: {
    name: string
    bf: {
      friends: boolean
      together: boolean
      sent: boolean
      received: boolean
      wouldDrop: string | null
      theirs: string | null
    }
  } = $props()
</script>

{#snippet act(action: string, label: string, variant: "filled" | "outlined" | "transparent", toast: () => string, confirm?: () => string)}
  <form method="post" action="?/bf" use:enhance={withToast(toast, { confirm })}>
    <input type="hidden" name="do" value={action} />
    <Button type="submit" size="small" {variant} color={variant === "filled" ? "primary" : undefined}>{label}</Button>
  </form>
{/snippet}

{#if bf.together}
  <div class="ui-layout-row ui-small fh-friend-buttons">
    <strong>{m.bf_together()}</strong>
    {@render act("end", m.bf_end(), "transparent", m.bf_toast_done, m.bf_end_confirm)}
  </div>
{:else if bf.friends}
  <div class="fh-bf ui-layout-column ui-small">
    {#if bf.received}
      <p><strong>{m.bf_wants({ name })}</strong></p>
      {#if bf.wouldDrop}<p class="fh-muted">{m.bf_accept_drop({ current: bf.wouldDrop })}</p>{/if}
      <div class="ui-layout-row ui-small fh-friend-buttons">
        {@render act("accept", m.friend_accept(), "filled", m.bf_toast_done)}
        {@render act("decline", m.friend_decline(), "outlined", m.bf_toast_done)}
      </div>
    {:else if bf.sent}
      <div class="ui-layout-row ui-small fh-friend-buttons">
        <span class="fh-muted">{m.bf_sent()}</span>
        {@render act("cancel", m.friend_cancel(), "transparent", m.bf_toast_done)}
      </div>
    {:else}
      <div class="ui-layout-row ui-small fh-friend-buttons">
        {@render act("request", m.bf_ask(), "outlined", m.bf_toast_sent)}
      </div>
      {#if bf.wouldDrop}<p class="fh-muted">{m.bf_would_drop({ name, current: bf.wouldDrop })}</p>{/if}
    {/if}
    {#if bf.theirs && !bf.received}<p class="fh-muted">{m.bf_theirs({ name, other: bf.theirs })}</p>{/if}
  </div>
{/if}
