<!--
  What you can do on someone else's profile, in a fixed order so it reads
  calmly on a phone: a request to answer (in its own box), where the two of
  you stand, the main buttons side by side, and last the quiet "undo the
  friendship" buttons. Plain forms; enhanced with toasts.
-->
<script lang="ts">
  import { Button } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { withToast } from "#lib/client/toast.ts"
  import type { Relation } from "#lib/domain/friends.ts"
  import { m } from "#lib/paraglide/messages.js"

  let {
    username,
    name,
    relation,
    bf,
  }: {
    username: string
    name: string
    relation: Relation
    bf: {
      friends: boolean
      together: boolean
      sent: boolean
      received: boolean
      wouldDrop: string | null
      theirs: string | null
    } | null
  } = $props()

  const canAskBf = $derived(!!bf?.friends && !bf.together && !bf.sent && !bf.received)
</script>

{#snippet act(
  formAction: "?/friend" | "?/bf",
  action: string,
  label: string,
  variant: "filled" | "outlined" | "transparent",
  toast: () => string,
  confirm?: () => string,
)}
  <form method="post" action={formAction} use:enhance={withToast(toast, { confirm })}>
    <input type="hidden" name="do" value={action} />
    <Button type="submit" size="small" {variant} color={variant === "filled" ? "primary" : undefined}>{label}</Button>
  </form>
{/snippet}

<div class="ui-layout-column fh-profile-actions">
  {#if relation === "request_received"}
    <div class="fh-profile-ask">
      <p><strong>{m.friend_wants({ name })}</strong></p>
      <div class="fh-profile-tools">
        {@render act("?/friend", "accept", m.friend_accept(), "filled", m.friend_toast_done)}
        {@render act("?/friend", "decline", m.friend_decline(), "outlined", m.friend_toast_done)}
      </div>
    </div>
  {/if}

  {#if bf?.received}
    <div class="fh-profile-ask">
      <p><strong>{m.bf_wants({ name })}</strong></p>
      {#if bf.wouldDrop}<p class="fh-muted">{m.bf_accept_drop({ current: bf.wouldDrop })}</p>{/if}
      <div class="fh-profile-tools">
        {@render act("?/bf", "accept", m.friend_accept(), "filled", m.bf_toast_done)}
        {@render act("?/bf", "decline", m.friend_decline(), "outlined", m.bf_toast_done)}
      </div>
    </div>
  {/if}

  {#if bf?.together}
    <p class="fh-profile-relation"><strong>{m.bf_together()}</strong></p>
  {:else if relation === "friends"}
    <p class="fh-profile-relation"><span>{m.friend_are()}</span></p>
  {/if}

  {#if relation === "request_sent"}
    <div class="fh-profile-pending">
      <span class="fh-muted">{m.friend_sent()}</span>
      {@render act("?/friend", "cancel", m.friend_cancel(), "transparent", m.friend_toast_done)}
    </div>
  {/if}
  {#if bf?.sent}
    <div class="fh-profile-pending">
      <span class="fh-muted">{m.bf_sent()}</span>
      {@render act("?/bf", "cancel", m.friend_cancel(), "transparent", m.bf_toast_done)}
    </div>
  {/if}

  <div class="fh-profile-tools">
    {#if relation === "none"}
      {@render act("?/friend", "request", m.friend_add(), "filled", m.friend_toast_sent)}
    {:else if canAskBf}
      {@render act("?/bf", "request", m.bf_ask(), "outlined", m.bf_toast_sent)}
    {/if}
    <Button href="/messages/{username}" size="small" variant="outlined">💬 {m.profile_message()}</Button>
  </div>

  {#if canAskBf && bf?.wouldDrop}<p class="fh-muted">{m.bf_would_drop({ name, current: bf.wouldDrop })}</p>{/if}
  {#if bf?.theirs && !bf.received && !bf.together}<p class="fh-muted">{m.bf_theirs({ name, other: bf.theirs })}</p>{/if}

  {#if relation === "friends"}
    <div class="fh-profile-quiet">
      {#if bf?.together}
        {@render act("?/bf", "end", m.bf_end(), "transparent", m.bf_toast_done, m.bf_end_confirm)}
      {/if}
      {@render act("?/friend", "unfriend", m.friend_remove(), "transparent", m.friend_toast_done, m.friend_remove_confirm)}
    </div>
  {/if}
</div>
