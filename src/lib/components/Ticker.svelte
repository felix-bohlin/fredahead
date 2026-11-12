<!--
  "LAJV!": the strip under the header that scrolls the latest shouts and
  site happenings (domain/ticker.ts), like the old portals' news tickers.
  Loaded after the page (it isn't worth a query on every page load), then
  again whenever the pulse sees a new shout or feed event. Pauses on hover
  and focus; with reduced motion it stands still and scrolls by hand.
-->
<script lang="ts">
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import Sentence, { slot } from "#lib/components/Sentence.svelte"
  import { POINTS_CONFIG } from "#lib/config/points.ts"
  import MoodBadge from "#lib/components/MoodBadge.svelte"
  import type { TickerItem, TickerPerson } from "#lib/domain/ticker.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let {
    onmembers,
    onopen,
  }: {
    onmembers?: (count: number) => void
    /** The label is a link to Megafonen; this opens it in place instead. */
    onopen?: (event: MouseEvent) => void
  } = $props()

  let items = $state<TickerItem[]>([])
  // What the list was loaded at, so a pulse with the same heads changes nothing.
  let loadedAt = ""

  async function load(key: string) {
    loadedAt = key
    try {
      const response = await fetch("/api/ticker")
      if (!response.ok) return
      const data = (await response.json()) as { items: TickerItem[]; members: number }
      items = data.items
      onmembers?.(data.members)
    } catch {
      // Offline or between deploys: keep what's showing.
    }
  }

  // Once the pulse runs (its first values are the page's own), and again
  // whenever it sees a new shout or feed event.
  $effect(() => {
    if (!pulse.live) return
    const key = `${pulse.head}:${pulse.shoutHead}`
    if (key !== loadedAt) void load(key)
  })

  const person = (user: TickerPerson) =>
    user.status === "deleted" ? { label: m.former_member() } : { href: `/u/${user.username}`, label: user.displayName, name: true }
  // Seconds for one full lap: long enough to read, whatever the length.
  const lap = $derived(Math.max(20, items.length * 7))
</script>

{#snippet line(item: TickerItem)}
  {#if item.kind === "shout"}
    {@const author = person(item.author)}
    <span aria-hidden="true">📣</span>
    {#if author.href}<a class="fh-name" href={author.href}>{author.label}</a>{:else}<strong>{author.label}</strong>{/if}: {item.text}
  {:else if item.kind === "joined"}
    <span aria-hidden="true">👋</span> <Sentence text={m.event_joined({ actor: slot("actor") })} links={{ actor: person(item.actor) }} />
  {:else if item.kind === "birthday"}
    <span aria-hidden="true">🎂</span>
    <Sentence
      text={m.event_birthday({ actor: slot("actor"), wall: slot("wall") })}
      links={{ actor: person(item.actor), wall: { href: `/u/${item.actor.username}`, label: m.event_birthday_wall() } }}
    />
  {:else if item.kind === "friends"}
    <Sentence text={m.event_friends({ actor: slot("actor"), target: slot("target") })} links={{ actor: person(item.actor), target: person(item.target) }} />
  {:else if item.kind === "bf_new"}
    <Sentence text={m.event_bf_new({ actor: slot("actor"), target: slot("target") })} links={{ actor: person(item.actor), target: person(item.target) }} />
  {:else if item.kind === "level_up"}
    {@const level = POINTS_CONFIG.levels[item.level - 1]}
    <span aria-hidden="true">⭐</span>
    <Sentence
      text={m.event_level_up({ actor: slot("actor"), level: item.level, title: level ? level[getLocale()] : "" })}
      links={{ actor: person(item.actor) }}
    />
  {:else if item.kind === "status"}
    {#if item.text}
      <Sentence text={m.event_status({ actor: slot("actor"), text: slot("text") })} links={{ actor: person(item.actor), text: { label: item.text } }} />
    {:else}
      <Sentence text={m.event_mood({ actor: slot("actor") })} links={{ actor: person(item.actor) }} />
    {/if}
    {#if item.mood}<MoodBadge mood={item.mood} />{/if}
  {/if}
{/snippet}

<section class="fh-ticker" aria-labelledby="fh-ticker-label">
  <!-- The label is a way in: the shouts it scrolls are Megafonen's. -->
  <a class="fh-ticker-label" id="fh-ticker-label" href="/shouts" onclick={onopen}>{m.ticker_label()}<span class="ui-sr-only">, {m.ticker_open()}</span></a>
  <div class="fh-ticker-window">
    {#if items.length}
      <div class="fh-ticker-belt" style:--fh-ticker-lap="{lap}s">
        <ul class="fh-ticker-track">
          {#each items as item (`${item.kind}-${item.id}`)}
            <li>{@render line(item)}</li>
          {/each}
        </ul>
        <!-- The second copy makes the loop seamless; it's only for the eyes. -->
        <ul class="fh-ticker-track fh-ticker-copy" aria-hidden="true" inert>
          {#each items as item (`${item.kind}-${item.id}`)}
            <li>{@render line(item)}</li>
          {/each}
        </ul>
      </div>
    {:else}
      <p class="fh-ticker-quiet">{m.ticker_quiet()}</p>
    {/if}
  </div>
</section>
