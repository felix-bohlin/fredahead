<script lang="ts">
  import EmptyState from "#lib/opui-next/components/EmptyState/EmptyState.svelte"
  import { Button } from "opui-css/svelte"
  import { onMount } from "svelte"
  import { markNotificationsRead } from "#lib/client/notifications.ts"
  import NotificationLine from "#lib/components/NotificationLine.svelte"
  import { actorName, notificationHref } from "#lib/components/notification-text.ts"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { data } = $props()

  const newest = $derived(data.items[0]?.updatedAt ?? 0)
  const anyUnread = $derived(data.items.some((item) => !item.readAt))

  // Opening the page reads what it shows (without JavaScript: the button).
  onMount(() => {
    if (anyUnread) void markNotificationsRead(newest)
  })
</script>

<svelte:head>
  <title>{m.notifications_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>{m.notifications_title()}</h1>

  {#if anyUnread}
    <noscript>
      <form method="post" action="?/read">
        <input type="hidden" name="upTo" value={newest} />
        <Button type="submit" size="small" variant="outlined">{m.notifications_mark_read()}</Button>
      </form>
    </noscript>
  {/if}

  {#if data.items.length}
    <ol class="fh-notifications">
      {#each data.items as item (item.id)}
        <li class="fh-notification" data-unread={item.readAt ? undefined : ""}>
          <UserAvatar
            name={actorName(item)}
            size="small"
            avatarKey={item.actorStatus === "deleted" ? null : item.actorAvatar}
          />
          <a class="fh-notification-link" href={notificationHref(item)}>
            <NotificationLine {item} now={data.now} />
          </a>
        </li>
      {/each}
    </ol>
  {:else}
    <EmptyState title={m.notifications_empty()} description={m.notifications_empty_hint()}>
      {#snippet icon()}🔔{/snippet}
    </EmptyState>
  {/if}

  {#if data.next}
    <Button href="?before={data.next}" variant="outlined">{m.notifications_more()}</Button>
  {/if}
</main>
