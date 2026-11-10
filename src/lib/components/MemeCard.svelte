<!--
  The "Friendship ended with Mudasir" card: the ex crossed out, then the new
  pair shaking hands. Variants: a solo breakup (no new best friend) and a
  reunion ("Friendship regained"). The meme lines stay in English (it's the
  meme); the caption above is in the reader's language.
-->
<script lang="ts">
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { m } from "#lib/paraglide/messages.js"

  type Person = { username: string; displayName: string; avatarKey: string | null; status: string }

  let {
    id,
    actor,
    ex,
    next,
    regained,
    at,
    now,
  }: {
    id: number
    actor: Person
    /** Null for a reunion without anyone dropped. */
    ex: Person | null
    next: Person | null
    regained: boolean
    at: number
    now: number
  } = $props()

  const first = (person: Person) => person.displayName.split(/\s+/)[0]
  const caption = $derived(
    ex === null && next
      ? m.meme_caption_regained({ actor: actor.displayName, target: next.displayName })
      : next
        ? m.meme_caption_ended({ actor: actor.displayName })
        : m.meme_caption_solo({ actor: actor.displayName }),
  )
</script>

<article class="fh-meme" id="a-{id}" aria-label={caption}>
  <p class="fh-meme-caption">
    <a href="/u/{actor.username}">{caption}</a>
    <span class="fh-muted">· <RelativeTime time={at} {now} /></span>
  </p>
  <div class="fh-meme-panel">
    {#if ex}
      <div class="fh-meme-row">
        <span class="fh-meme-ex">
          <UserAvatar name={ex.displayName} size="large" avatarKey={ex.avatarKey} />
          <span class="fh-meme-cross" aria-hidden="true"></span>
        </span>
        <p class="fh-meme-line">{m.meme_line_ended({ ex: first(ex) })}</p>
      </div>
    {/if}
    {#if next}
      <div class="fh-meme-row">
        <span class="fh-meme-pair">
          <UserAvatar name={actor.displayName} size="large" avatarKey={actor.avatarKey} />
          <span class="fh-meme-shake" aria-hidden="true">🤝</span>
          <UserAvatar name={next.displayName} size="large" avatarKey={next.avatarKey} />
        </span>
        <p class="fh-meme-line">
          {regained
            ? m.meme_line_regained({ name: first(next) })
            : m.meme_line_now({ name: first(next) })}
        </p>
      </div>
    {/if}
  </div>
</article>
