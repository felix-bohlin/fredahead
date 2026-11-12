<!--
  The bell's popover: an OPUI Menu (an anchored popover list of links) with
  the newest notifications. Loaded each time it opens, and opening it reads
  what it shows, like the notifications page. Without JavaScript it still
  opens (invoker commands are HTML) and links to the page.
-->
<script lang="ts">
  import { ListItem, Menu } from "opui-css/svelte"
  import { markNotificationsRead } from "#lib/client/notifications.ts"
  import NotificationLine from "#lib/components/NotificationLine.svelte"
  import SkeletonRows from "#lib/components/SkeletonRows.svelte"
  import { actorName, type NotificationItem, notificationHref } from "#lib/components/notification-text.ts"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { id }: { id: string } = $props()

  let status = $state<"idle" | "loading" | "failed" | "ready">("idle")
  let now = $state(0)
  let items = $state<NotificationItem[]>([])

  async function load() {
    // Keep showing the last list while refreshing it, rather than flashing "Loading".
    if (status !== "ready") status = "loading"
    try {
      const response = await fetch("/api/notifications", { headers: { accept: "application/json" } })
      if (!response.ok) throw new Error(String(response.status))
      const data = (await response.json()) as { now: number; items: NotificationItem[] }
      now = data.now
      items = data.items
      status = "ready"
      if (items.some((item) => !item.readAt)) void markNotificationsRead(items[0].updatedAt)
    } catch {
      if (status !== "ready") status = "failed"
    }
  }

  function ontoggle(event: ToggleEvent) {
    if (event.newState === "open") void load()
  }

  // A link inside an open popover doesn't close it, and client-side navigation
  // keeps it on screen: close it on the way out.
  function onclick(event: MouseEvent) {
    if (!(event.target as Element).closest("a")) return
    ;(event.currentTarget as HTMLElement).hidePopover()
  }
</script>

<Menu {id} align="end" class="fh-notif-menu" aria-label={m.notifications_title()} {ontoggle} {onclick}>
  {#if status === "ready" && items.length}
    {#each items as item (item.id)}
      <ListItem href={notificationHref(item)} data-unread={item.readAt ? undefined : ""}>
        {#snippet start()}
          <UserAvatar
            name={actorName(item)}
            size="small"
            avatarKey={item.actorStatus === "deleted" ? null : item.actorAvatar}
          />
        {/snippet}
        <div class="ui-text"><p><NotificationLine {item} {now} /></p></div>
      </ListItem>
    {/each}
  {:else if status === "ready"}
    <li class="fh-notif-menu-note fh-muted">{m.notifications_empty()}</li>
  {:else if status === "failed"}
    <li class="fh-notif-menu-note fh-error">{m.notifications_failed()}</li>
  {:else}
    <SkeletonRows item />
  {/if}
  <ListItem href="/notifications" borderTop>{m.notifications_see_all()}</ListItem>
</Menu>
