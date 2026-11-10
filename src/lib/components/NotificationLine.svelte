<!-- One notification's text: the sentence, the group count and how long ago. -->
<script lang="ts">
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import Sentence from "#lib/components/Sentence.svelte"
  import {
    actorName,
    type NotificationItem,
    notificationExtra,
    notificationText,
  } from "#lib/components/notification-text.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { item, now }: { item: NotificationItem; now: number } = $props()

  const extra = $derived(notificationExtra(item))
</script>

<Sentence text={notificationText(item)} links={{ actor: { label: actorName(item) } }} />
{#if extra}<span class="fh-muted"> · {extra}</span>{/if}
<span class="fh-muted"> · <RelativeTime time={item.updatedAt} {now} /></span>
{#if !item.readAt}<span class="ui-sr-only">({m.notifications_unread()})</span>{/if}
