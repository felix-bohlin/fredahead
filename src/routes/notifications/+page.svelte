<script lang="ts">
  import EmptyState from "#lib/opui-next/components/EmptyState/EmptyState.svelte"
  import { Button } from "opui-css/svelte"
  import { onMount } from "svelte"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import Sentence, { slot } from "#lib/components/Sentence.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { REACTIONS } from "#lib/domain/reactions.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data } = $props()

  type Item = (typeof data.items)[number]

  const newest = $derived(data.items[0]?.updatedAt ?? 0)
  const anyUnread = $derived(data.items.some((item) => !item.readAt))

  function glyph(item: Item) {
    const id = (item.data as { emoji?: string } | null)?.emoji
    return REACTIONS.find((reaction) => reaction.id === id)?.glyph ?? "👍"
  }

  function text(item: Item): string {
    const actor = slot("actor")
    const message = item.subjectKind === "message" || item.subjectKind === "group_message"
    const on = item.subjectKind === "photo" ? "photo" : item.subjectKind === "comment" ? "comment" : item.onWall ? "wall" : "post"
    switch (item.kind) {
      case "wall_post":
        return m.notif_wall_post({ actor })
      case "reaction":
        if (message) return m.notif_reaction_message({ actor, emoji: glyph(item) })
        return {
          post: m.notif_reaction_post,
          wall: m.notif_reaction_wall,
          photo: m.notif_reaction_photo,
          comment: m.notif_reaction_comment,
        }[on]({ actor, emoji: glyph(item) })
      case "comment":
        return (on === "photo" ? m.notif_comment_photo : on === "wall" ? m.notif_comment_wall : m.notif_comment_post)({
          actor,
        })
      case "mention":
        if (shoutOf(item)) return m.notif_mention_shout({ actor })
        if (item.subjectKind === "group_message") return m.notif_mention_group({ actor })
        return (on === "comment" ? m.notif_mention_comment : on === "wall" ? m.notif_mention_wall : m.notif_mention_post)({
          actor,
        })
      case "bp_arrived":
        return m.notif_bp_arrived({ actor })
      case "poll_ended":
        return m.notif_poll_ended()
      case "joined_via_invite":
        return m.notif_joined_via_invite({ actor })
      case "friend_request":
        return m.notif_friend_request({ actor })
      case "friend_accepted":
        return m.notif_friend_accepted({ actor })
      case "bf_request":
        return m.notif_bf_request({ actor })
      case "bf_accepted":
        return m.notif_bf_accepted({ actor })
      case "bf_dropped":
        return m.notif_bf_dropped({ actor })
      case "new_login":
        return m.notif_new_login()
      case "group_added":
        return m.notif_group_added({ actor, name: String((item.data as { name?: string } | null)?.name ?? "") })
      default:
        return m.notif_unknown()
    }
  }

  const shoutOf = (item: Item) => (item.data as { shoutId?: number } | null)?.shoutId

  function href(item: Item) {
    if (item.kind === "new_login") return "/settings/security"
    const shout = shoutOf(item)
    if (shout) return `/shouts#shout-${shout}`
    if (
      ["joined_via_invite", "bp_arrived", "friend_request", "friend_accepted", "bf_request", "bf_accepted", "bf_dropped"].includes(
        item.kind,
      )
    )
      return `/u/${item.actorUsername}`
    return item.subjectId ? `/s/${item.subjectId}` : "/"
  }

  function extra(item: Item) {
    if (item.count < 2) return ""
    if (item.kind === "reaction") return m.notif_reactions_total({ count: item.count })
    if (item.kind === "comment") return m.notif_comments_total({ count: item.count })
    return ""
  }

  // Opening the page reads what it shows (without JavaScript: the button).
  onMount(async () => {
    if (!anyUnread) return
    const form = new FormData()
    form.set("upTo", String(newest))
    await fetch("?/read", { method: "POST", body: form, headers: { "x-sveltekit-action": "true" } })
    await pulse.refresh()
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
        {@const gone = item.actorStatus === "deleted"}
        <li class="fh-notification" data-unread={item.readAt ? undefined : ""}>
          <UserAvatar
            name={gone || !item.actorName ? m.former_member() : item.actorName}
            size="small"
            avatarKey={gone ? null : item.actorAvatar}
          />
          <a class="fh-notification-link" href={href(item)}>
            <Sentence
              text={text(item)}
              links={{ actor: { label: gone || !item.actorName ? m.former_member() : item.actorName } }}
            />
            {#if extra(item)}<span class="fh-muted"> · {extra(item)}</span>{/if}
            <span class="fh-muted"> · <RelativeTime time={item.updatedAt} now={data.now} /></span>
            {#if !item.readAt}<span class="ui-sr-only">({m.notifications_unread()})</span>{/if}
          </a>
        </li>
      {/each}
    </ol>
  {:else}
    <EmptyState label={m.notifications_empty()} description={m.notifications_empty_hint()}>
      {#snippet icon()}🔔{/snippet}
    </EmptyState>
  {/if}

  {#if data.next}
    <Button href="?before={data.next}" variant="outlined">{m.notifications_more()}</Button>
  {/if}
</main>
