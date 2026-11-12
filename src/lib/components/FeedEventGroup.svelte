<!--
  Several of the same happening as one feed row (domain/feed-groups.ts):
  "Anna, Jonas, Sara å 2 till klättrade till nivå 2", "Kim, Sara å Erik
  klottrade på Annas vägg" (with each greeting quoted). The sentences are
  the single-row ones with a list of names where the one name was.
-->
<script lang="ts">
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import Sentence, { slot } from "#lib/components/Sentence.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { POINTS_CONFIG } from "#lib/config/points.ts"
  import { shortList } from "#lib/domain/feed-groups.ts"
  import { possessive } from "#lib/domain/names.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"
  import type { FeedItem, FeedUser } from "#lib/server/services/feed.ts"

  type Groupable = Extract<FeedItem, { kind: "level_up" | "joined" | "wall_post" }>

  let { items, now }: { items: Groupable[]; now: number } = $props()

  const first = $derived(items[0])
  // Everyone once, newest first (two greetings from one person are one name).
  const actors = $derived([...new Map(items.map((item) => [item.actor.id, item.actor])).values()])
  const list = $derived(shortList(actors))
  const person = (user: FeedUser, label = user.displayName) =>
    user.status === "deleted" ? { label: m.former_member() } : { href: `/u/${user.username}`, label, name: true }
  const excerpt = (text: string) => (text.length > 120 ? `${text.slice(0, 117).trimEnd()}…` : text)

  type Link = { href?: string; label: string; name?: boolean }
  const sentence = $derived.by((): { text: string; links: Record<string, Link>; after: string } => {
    const actor = slot("actors")
    if (first.kind === "level_up") {
      const level = POINTS_CONFIG.levels[first.level - 1]
      return { text: m.event_level_up({ actor, level: first.level, title: level ? level[getLocale()] : "" }), links: {}, after: " 🎉" }
    }
    if (first.kind === "wall_post")
      return {
        text: m.event_wall_post({ actor, owner: slot("owner") }),
        links: { owner: person(first.target, possessive(first.target.displayName, getLocale())) },
        after: "",
      }
    return { text: m.event_joined({ actor }), links: {}, after: "" }
  })
  const parts = $derived(sentence.text.split(slot("actors")))
</script>

{#snippet names()}
  {#each list.shown as actor, i (actor.id)}
    {@const link = person(actor)}
    {#if i > 0}{i === list.shown.length - 1 && !list.more ? ` ${m.list_and()} ` : ", "}{/if}
    {#if link.href}<a class="fh-name" href={link.href}>{link.label}</a>{:else}<strong>{link.label}</strong>{/if}
  {/each}
  {#if list.more}{` ${m.list_and()} ${m.list_more({ count: list.more })}`}{/if}
{/snippet}

<article class="fh-event fh-event-group" id="a-{first.id}">
  <!-- OPUI's avatar group as a plain row of faces: decoration, the names are in the sentence. -->
  <div class="ui-avatar-group fh-event-faces" aria-hidden="true">
    {#each actors.slice(0, 3) as actor (actor.id)}
      <UserAvatar name={actor.displayName} size="x-small" avatarKey={actor.status === "deleted" ? null : actor.avatarKey} />
    {/each}
  </div>
  <div class="fh-event-body">
    <p>
      <Sentence text={parts[0] ?? ""} links={sentence.links} />{@render names()}<Sentence text={parts[1] ?? ""} links={sentence.links} />{sentence.after}
      <span class="fh-muted">· <RelativeTime time={first.createdAt} {now} /></span>
    </p>
    {#if first.kind === "wall_post"}
      {#each items as item (item.id)}
        {#if item.kind === "wall_post" && item.post.body}
          <a class="fh-event-quote" href="/s/{item.post.id}"><strong>{item.actor.status === "deleted" ? m.former_member() : item.actor.displayName.split(/\s+/)[0]}:</strong> {excerpt(item.post.body)}</a>
        {/if}
      {/each}
    {/if}
  </div>
</article>
