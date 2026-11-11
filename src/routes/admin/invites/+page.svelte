<script lang="ts">
  import { Button, List, ListItem } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { withToast } from "#lib/client/toast.ts"
  import { DEFAULT_INVITE_LIMIT, INVITE_GRANT } from "#lib/domain/limits.ts"
  import { formatDate } from "#lib/format.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data } = $props()
</script>

<svelte:head>
  <title>{m.admin_invites_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>{m.admin_invites_title()}</h1>
  <p>{m.admin_invites_lead({ limit: DEFAULT_INVITE_LIMIT, count: INVITE_GRANT })}</p>

  {#if data.requests.length}
    <List bordered>
      {#each data.requests as request (request.id)}
        <ListItem
          label={request.displayName}
          description={m.admin_invites_usage({
            used: request.inUse,
            limit: request.limit,
            date: formatDate(request.requestedAt!, getLocale()),
          })}
        >
          {#snippet end()}
            <div class="ui-layout-row ui-small">
              <form method="post" action="?/approve" use:enhance={withToast(m.admin_invites_approved)}>
                <input type="hidden" name="userId" value={request.id} />
                <Button type="submit" size="small" variant="filled" color="primary">{m.admin_invites_approve({ count: INVITE_GRANT })}</Button>
              </form>
              <form method="post" action="?/decline" use:enhance={withToast(m.admin_invites_declined)}>
                <input type="hidden" name="userId" value={request.id} />
                <Button type="submit" size="small" variant="transparent">{m.admin_invites_decline()}</Button>
              </form>
            </div>
          {/snippet}
        </ListItem>
      {/each}
    </List>
  {:else}
    <p class="fh-muted">{m.admin_invites_none()}</p>
  {/if}
</main>
