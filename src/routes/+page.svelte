<script lang="ts">
  import { Button, Card, CardActions, CardContent, CardHeader, Tabs, TabsItem, TabsLabel } from "opui-css/svelte"
  import { MediaQuery } from "svelte/reactivity"
  import { goto, invalidateAll, preloadData } from "$app/navigation"
  import { page } from "$app/state"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import Composer from "#lib/components/Composer.svelte"
  import FeedEvent from "#lib/components/FeedEvent.svelte"
  import MemeCard from "#lib/components/MemeCard.svelte"
  import PostCard from "#lib/components/PostCard.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { FEED_TABS, type FeedTab } from "#lib/domain/feed.ts"
  import { hasNewActivity } from "#lib/domain/pulse.ts"
  import EmptyState from "#lib/opui-next/components/EmptyState/EmptyState.svelte"
  import LoadMore from "#lib/opui-next/components/LoadMore/LoadMore.svelte"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale, locales } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()

  const tabLabels: Record<FeedTab, () => string> = {
    all: m.feed_tab_all,
    posts: m.feed_tab_posts,
    events: m.feed_tab_events,
  }
  const firstName = $derived(data.user?.displayName.split(/\s+/)[0] ?? "")
  const tabHref = (tab: FeedTab) => (tab === "all" ? "/" : `/?tab=${tab}`)
  // Older pages loaded in place (with JavaScript); reset when the page's data changes.
  type Item = NonNullable<typeof data.feed>["items"][number]
  let older = $state<{ items: Item[]; next: number | null } | null>(null)
  $effect(() => {
    void data.feed
    older = null
  })
  const items = $derived([...(data.feed?.items ?? []), ...(older?.items ?? [])])
  const next = $derived(older ? older.next : (data.feed?.next ?? null))
  let loadedStatus = $state("")

  async function loadOlder(href: string) {
    const result = await preloadData(href)
    const feed = result.type === "loaded" ? (result.data as typeof data).feed : null
    if (!feed) {
      await goto(href)
      return
    }
    older = { items: [...(older?.items ?? []), ...feed.items], next: feed.next }
    loadedStatus = m.more_loaded()
  }

  // Matches the side column's breakpoint in app.css: only poll while it shows.
  const wide = new MediaQuery("width >= 76rem", false)

  // Something newer than what this page loaded with (from the pulse).
  const fresh = $derived(!data.feed?.older && hasNewActivity(pulse.head, data.pulse?.head ?? null))
</script>

<svelte:head>
  <title>{m.site_name()}</title>
</svelte:head>

{#if data.user && data.feed}
<div class="fh-home">
  <main class="fh-main ui-layout-column">
    <h1>{m.hello({ name: data.user.displayName })}</h1>
    {#each data.celebrations?.birthdays ?? [] as person (person.id)}
      <aside class="fh-birthday-banner" aria-label={m.birthday_banner_label()}>
        <UserAvatar name={person.displayName} size="small" avatarKey={person.avatarKey} crown href="/u/{person.username}" />
        <p>
          {person.id === data.user.id ? m.birthday_banner_you() : m.birthday_banner({ name: person.displayName })}
          {#if person.id !== data.user.id}<a href="/u/{person.username}">{m.birthday_banner_wall()} →</a>{/if}
        </p>
      </aside>
    {/each}
    {#if !data.feed.older}
      <Composer name={firstName} {form} />
    {/if}

    <!-- OPUI Tabs are radios; changing one loads that tab (a plain GET form without
         JavaScript). overflow="wrap": the default scroll layout assumes a panel per
         tab and clips the labels without one (logged in felix-bohlin/ui#443). -->
    <form method="get" action="/" class="fh-feed-tabs">
      <Tabs name="tab" variant="line" overflow="wrap" value={data.feed.tab} aria-label={m.feed_label()}>
        {#each FEED_TABS as tab (tab)}
          <TabsItem value={tab} onchange={() => goto(tabHref(tab), { reset: false })}>
            <TabsLabel>{tabLabels[tab]()}</TabsLabel>
          </TabsItem>
        {/each}
      </Tabs>
      <noscript><Button type="submit" size="small" variant="outlined">{m.feed_show()}</Button></noscript>
    </form>

    {#if fresh}
      <Button class="fh-new" size="small" variant="filled" color="primary" onclick={() => invalidateAll()}>
        {m.feed_new()} · {m.feed_show_new()}
      </Button>
    {/if}

    <section class="ui-layout-column fh-feed" aria-label={m.feed_label()}>
      {#each items as item (item.id)}
        {#if item.kind === "post"}
          <PostCard post={item.post} now={data.now} />
        {:else if item.kind === "bf_ended"}
          <MemeCard id={item.id} actor={item.actor} ex={item.target} next={item.next} regained={item.regained} at={item.createdAt} now={data.now} />
        {:else if item.kind === "bf_regained"}
          <MemeCard id={item.id} actor={item.actor} ex={null} next={item.target} regained at={item.createdAt} now={data.now} />
        {:else}
          <FeedEvent {item} now={data.now} />
        {/if}
      {:else}
        <EmptyState title={m.feed_empty()} description={m.feed_empty_hint()}>
          {#snippet icon()}🎈{/snippet}
          {#snippet actions()}<Button href="/invites" variant="outlined">{m.nav_invites()}</Button>{/snippet}
        </EmptyState>
      {/each}
    </section>

    {#if next}
      <LoadMore
        href="/?{data.feed.tab === 'all' ? '' : `tab=${data.feed.tab}&`}before={next}"
        label={m.feed_more()}
        loadingLabel={m.loading()}
        status={loadedStatus}
        onloadmore={loadOlder}
      />
    {/if}
  </main>

  <!-- Wide screens: the shoutbox beside the feed (narrow ones use the floating button). -->
  <aside class="fh-home-shouts" aria-labelledby="fh-home-shouts-title">
    <h2 id="fh-home-shouts-title">📣 {m.shoutbox_title()}</h2>
    {#if wide.current}
      {#await import("#lib/components/Shoutbox.svelte")}
        <p class="fh-muted">{m.loading()}</p>
      {:then { default: Shoutbox }}
        <Shoutbox me={data.user} />
      {/await}
    {:else}
      <!-- Before hydration and without JavaScript. -->
      <a href="/shouts">{m.shoutbox_open()} →</a>
    {/if}
  </aside>
</div>
{:else}
<main class="fh-page">
    <Card as="section" variant="outlined" density="spacious" class="fh-hero">
      <CardHeader>
        <h1 class="fh-logo">{m.site_name()}</h1>
        <p>{m.tagline()}</p>
      </CardHeader>
      <CardContent>
        <p>{m.coming_soon()}</p>
      </CardContent>
      <CardActions>
        <Button href="/login" variant="filled" color="primary">{m.log_in()}</Button>
        <form method="post" action="/language" class="ui-layout-row">
          <input type="hidden" name="back" value={page.url.pathname + page.url.search} />
          {#each locales as locale (locale)}
            <Button
              type="submit"
              name="locale"
              value={locale}
              variant={getLocale() === locale ? "tonal" : "outlined"}
              size="small"
              aria-pressed={getLocale() === locale}
            >
              {locale === "sv" ? m.language_sv() : m.language_en()}
            </Button>
          {/each}
        </form>
      </CardActions>
    </Card>
</main>
{/if}
