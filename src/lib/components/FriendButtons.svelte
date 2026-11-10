<!-- What you can do about a friendship from someone's profile. Plain forms; enhanced with toasts. -->
<script lang="ts">
  import { Button } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { withToast } from "#lib/client/toast.ts"
  import type { Relation } from "#lib/domain/friends.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { relation, name }: { relation: Relation; name: string } = $props()
</script>

{#snippet act(action: string, label: string, variant: "filled" | "outlined" | "transparent", toast: () => string, confirm?: () => string)}
  <form method="post" action="?/friend" use:enhance={withToast(toast, { confirm })}>
    <input type="hidden" name="do" value={action} />
    <Button type="submit" size="small" {variant} color={variant === "filled" ? "primary" : undefined}>{label}</Button>
  </form>
{/snippet}

<div class="ui-layout-row ui-small fh-friend-buttons">
  {#if relation === "none"}
    {@render act("request", m.friend_add(), "filled", m.friend_toast_sent)}
  {:else if relation === "request_sent"}
    <span class="fh-muted">{m.friend_sent()}</span>
    {@render act("cancel", m.friend_cancel(), "transparent", m.friend_toast_done)}
  {:else if relation === "request_received"}
    <strong>{m.friend_wants({ name })}</strong>
    {@render act("accept", m.friend_accept(), "filled", m.friend_toast_done)}
    {@render act("decline", m.friend_decline(), "outlined", m.friend_toast_done)}
  {:else if relation === "friends"}
    <span>{m.friend_are()}</span>
    {@render act("unfriend", m.friend_remove(), "transparent", m.friend_toast_done, m.friend_remove_confirm)}
  {/if}
</div>
