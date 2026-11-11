<!-- A compact feed row: "Anna wrote on Erik's wall", "Erik added 3 photos to Fest". -->
<script lang="ts">
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import Sentence, { slot } from "#lib/components/Sentence.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { POINTS_CONFIG } from "#lib/config/points.ts"
  import { possessive } from "#lib/domain/names.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"
  import type { FeedItem, FeedUser } from "#lib/server/services/feed.ts"

  let {
    item,
    now,
  }: {
    item: Exclude<FeedItem, { kind: "post" | "bf_ended" | "bf_regained" }>
    now: number
  } = $props()

  const person = (user: FeedUser, label = user.displayName) =>
    user.status === "deleted"
      ? { label: m.former_member() }
      : { href: `/u/${user.username}`, label, name: true }
  const excerpt = (text: string) => (text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text)
</script>

<article class="fh-event" id="a-{item.id}">
  <UserAvatar
    name={item.actor.displayName}
    size="x-small"
    avatarKey={item.actor.status === "deleted" ? null : item.actor.avatarKey}
    href={item.actor.status === "deleted" ? undefined : `/u/${item.actor.username}`}
    decorative
  />
  <div class="fh-event-body">
    <p>
      {#if item.kind === "joined" && item.birthdayPerson}
        🎂 <Sentence text={m.event_bp_arrived({ actor: slot("actor") })} links={{ actor: person(item.actor) }} /> 🎉
      {:else if item.kind === "joined"}
        <Sentence text={m.event_joined({ actor: slot("actor") })} links={{ actor: person(item.actor) }} />
      {:else if item.kind === "birthday"}
        🎂 <Sentence
          text={m.event_birthday({ actor: slot("actor"), wall: slot("wall") })}
          links={{
            actor: person(item.actor),
            wall: item.actor.status === "deleted" ? { label: "" } : { href: `/u/${item.actor.username}`, label: m.event_birthday_wall() },
          }}
        />
      {:else if item.kind === "wall_post"}
        <Sentence
          text={m.event_wall_post({ actor: slot("actor"), owner: slot("owner") })}
          links={{
            actor: person(item.actor),
            owner: person(item.target, possessive(item.target.displayName, getLocale())),
          }}
        />
      {:else if item.kind === "photos"}
        <Sentence
          text={m.event_photos({ count: item.count, actor: slot("actor"), album: slot("album") })}
          links={{
            actor: person(item.actor),
            album: item.album ? { href: `/albums/${item.album.id}`, label: item.album.title } : { label: "" },
          }}
        />
      {:else if item.kind === "friends"}
        <Sentence
          text={m.event_friends({ actor: slot("actor"), target: slot("target") })}
          links={{ actor: person(item.actor), target: person(item.target) }}
        />
      {:else if item.kind === "bf_new"}
        <Sentence
          text={m.event_bf_new({ actor: slot("actor"), target: slot("target") })}
          links={{ actor: person(item.actor), target: person(item.target) }}
        />
      {:else if item.kind === "poll_ended"}
        <Sentence
          text={m.event_poll_ended({ actor: slot("actor"), question: slot("question") })}
          links={{
            actor: person(item.actor, possessive(item.actor.displayName, getLocale())),
            question: { href: `/s/${item.post.id}`, label: excerpt(item.post.body) },
          }}
        />
        📊
      {:else if item.kind === "level_up"}
        {@const level = POINTS_CONFIG.levels[item.level - 1]}
        <Sentence
          text={m.event_level_up({ actor: slot("actor"), level: item.level, title: level ? level[getLocale()] : "" })}
          links={{ actor: person(item.actor) }}
        />
        🎉
      {:else if item.kind === "status"}
        <Sentence
          text={m.event_status({ actor: slot("actor"), text: slot("text") })}
          links={{ actor: person(item.actor), text: { label: item.text } }}
        />
      {/if}
      <span class="fh-muted">· <RelativeTime time={item.createdAt} {now} /></span>
    </p>
    {#if item.kind === "wall_post" && item.post.body}
      <a class="fh-event-quote" href="/s/{item.post.id}">{excerpt(item.post.body)}</a>
    {:else if item.kind === "photos"}
      <ul class="fh-event-photos">
        {#each item.photos as photo, i (photo.id)}
          <li>
            <a href="/photos/{photo.id}">
              <img
                src={mediaUrl("photo", photo.key)}
                alt={m.post_photo_alt({ n: i + 1, count: item.photos.length })}
                loading="lazy"
              />
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</article>
