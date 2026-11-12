<script lang="ts">
  import EmptyState from "#lib/opui-next/components/EmptyState/EmptyState.svelte"
  import { Button } from "opui-css/svelte"
  import { onMount } from "svelte"
  import { enhance } from "$app/forms"
  import { markNotificationsRead } from "#lib/client/notifications.ts"
  import { withToast } from "#lib/client/toast.ts"
  import NotificationLine from "#lib/components/NotificationLine.svelte"
  import { actorName, type NotificationItem, notificationHref } from "#lib/components/notification-text.ts"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { type DayBucket, dayBucket } from "#lib/domain/time.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data } = $props()

  const newest = $derived(data.items[0]?.updatedAt ?? 0)
  const anyUnread = $derived(data.items.some((item) => !item.readAt))

  // Newest first, so each day is one run of rows.
  const days = $derived.by(() => {
    const runs: { bucket: DayBucket; items: NotificationItem[] }[] = []
    for (const item of data.items) {
      const bucket = dayBucket(item.updatedAt, data.now)
      const last = runs.at(-1)
      if (last?.bucket === bucket) last.items.push(item)
      else runs.push({ bucket, items: [item] })
    }
    return runs
  })
  const dayName: Record<DayBucket, () => string> = {
    today: m.notifications_today,
    yesterday: m.notifications_yesterday,
    earlier: m.notifications_earlier,
  }

  // A request notification lasts as long as the request: answer it right here,
  // through the profile's own actions (without JavaScript you land there).
  function answers(item: NotificationItem) {
    if (item.actorStatus !== "active" || !item.actorUsername) return null
    if (item.kind === "friend_request") return { action: "friend", toast: m.friend_toast_done, confirm: undefined }
    if (item.kind === "bf_request") {
      const current = data.bestFriend
      return {
        action: "bf",
        toast: m.bf_toast_done,
        confirm: current ? () => m.bf_accept_drop({ current }) : undefined,
      }
    }
    return null
  }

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
    {#each days as { bucket, items } (bucket)}
      <section class="fh-notification-day" aria-labelledby="fh-notifications-{bucket}">
        <h2 id="fh-notifications-{bucket}">{dayName[bucket]()}</h2>
        <ol class="fh-notifications">
          {#each items as item (item.id)}
            {@const answer = answers(item)}
            <li class="fh-notification" data-unread={item.readAt ? undefined : ""}>
              <UserAvatar
                name={actorName(item)}
                size="small"
                avatarKey={item.actorStatus === "deleted" ? null : item.actorAvatar}
              />
              <div class="fh-notification-body">
                <a class="fh-notification-link" href={notificationHref(item)}>
                  <NotificationLine {item} now={data.now} />
                </a>
                {#if answer}
                  <div class="fh-notification-answer" role="group" aria-label={m.notifications_answer({ name: actorName(item) })}>
                    <form
                      method="post"
                      action="/u/{item.actorUsername}?/{answer.action}"
                      use:enhance={withToast(answer.toast, { confirm: answer.confirm })}
                    >
                      <input type="hidden" name="do" value="accept" />
                      <Button type="submit" size="small" variant="filled" color="primary">{m.friend_accept()}</Button>
                    </form>
                    <form method="post" action="/u/{item.actorUsername}?/{answer.action}" use:enhance={withToast(answer.toast)}>
                      <input type="hidden" name="do" value="decline" />
                      <Button type="submit" size="small" variant="outlined">{m.friend_decline()}</Button>
                    </form>
                  </div>
                {/if}
              </div>
            </li>
          {/each}
        </ol>
      </section>
    {/each}
  {:else}
    <EmptyState label={m.notifications_empty()} description={m.notifications_empty_hint()}>
      {#snippet icon()}🔔{/snippet}
    </EmptyState>
  {/if}

  {#if data.next}
    <Button href="?before={data.next}" variant="outlined">{m.notifications_more()}</Button>
  {/if}
</main>
