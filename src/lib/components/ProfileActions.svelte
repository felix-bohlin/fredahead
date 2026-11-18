<!--
  What you can do on someone else's profile, in a fixed order so it reads
  calmly on a phone: a request to answer (in its own box), where the two of
  you stand, then the main row: write on the wall (what people come for),
  add or ask to be bästisar, a message, and ··· for the quiet "undo the
  friendship" buttons in a sheet. Asking someone to be your bästis when you
  already have one asks first ("…slutar du vara bästis med Sara"), instead
  of saying it before you've tapped anything. Plain forms; enhanced with
  toasts. The sheet opens with invoker commands, so it works without
  JavaScript too.
-->
<script lang="ts">
  import { Button, Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "opui-css/svelte"
  import { swallowClickThrough } from "#lib/client/click-through.ts"
  import Icon from "#lib/components/Icon.svelte"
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

  // "Klottra på väggen": to the wall's field, focused during the tap so a
  // phone's keyboard opens (without JavaScript it's a link to the field).
  function writeOnWall(event: MouseEvent) {
    const field = document.querySelector<HTMLTextAreaElement>("#fh-wall-write textarea")
    if (!field) return
    event.preventDefault()
    field.focus()
    field.scrollIntoView({ block: "center", behavior: "smooth" })
  }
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

  <div class="fh-profile-main">
    <Button href="#fh-wall-write" size="small" variant="filled" color="primary" class="fh-profile-write" onclick={writeOnWall}>
      <span aria-hidden="true">✍️</span> {m.wall_write_button()}
    </Button>
    {#if relation === "none"}
      {@render act("?/friend", "request", m.friend_add(), "outlined", m.friend_toast_sent)}
    {:else if canAskBf}
      {@render act("?/bf", "request", m.bf_ask(), "outlined", m.bf_toast_sent, bf?.wouldDrop ? () => m.bf_would_drop({ name, current: bf!.wouldDrop! }) : undefined)}
    {/if}
    <Button href="/messages/{username}" size="small" variant="outlined" round aria-label={m.profile_message()} title={m.profile_message()}>
      <Icon name="chat" />
    </Button>
    {#if relation === "friends"}
      <Button type="button" size="small" variant="outlined" round command="show-modal" commandfor="fh-friend-sheet" aria-label={m.profile_more()} title={m.profile_more()}>
        <Icon name="more" />
      </Button>
    {/if}
  </div>

  {#if bf?.theirs && !bf.received && !bf.together}<p class="fh-muted">{m.bf_theirs({ name, other: bf.theirs })}</p>{/if}
</div>

{#if relation === "friends"}
  <!-- The quiet ones: ending a bästis pair or a friendship, out of the way. -->
  <Drawer id="fh-friend-sheet" side="block-end" class="fh-friend-sheet" oncancel={swallowClickThrough}>
    <DrawerHeader closeButton closeLabel={m.close()}>
      <DrawerTitle>{m.profile_more()}</DrawerTitle>
    </DrawerHeader>
    <DrawerContent>
      <div class="ui-layout-column fh-profile-quiet">
        {#if bf?.together}
          {@render act("?/bf", "end", m.bf_end(), "outlined", m.bf_toast_done, m.bf_end_confirm)}
        {/if}
        {@render act("?/friend", "unfriend", m.friend_remove(), "outlined", m.friend_toast_done, m.friend_remove_confirm)}
      </div>
    </DrawerContent>
  </Drawer>
{/if}
