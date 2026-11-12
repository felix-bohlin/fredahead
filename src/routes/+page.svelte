<script lang="ts">
  import { Button, Card, CardActions, CardContent, CardHeader, Tabs, TabsItem, TabsLabel } from "opui-css/svelte"
  import { tick } from "svelte"
  import { MediaQuery } from "svelte/reactivity"
  import { goto, invalidateAll, preloadData } from "$app/navigation"
  import { page } from "$app/state"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import Composer from "#lib/components/Composer.svelte"
  import SkeletonRows from "#lib/components/SkeletonRows.svelte"
  import FeedEvent from "#lib/components/FeedEvent.svelte"
  import FeedEventGroup from "#lib/components/FeedEventGroup.svelte"
  import KrypinCard from "#lib/components/KrypinCard.svelte"
  import LevelParty from "#lib/components/LevelParty.svelte"
  import MemeCard from "#lib/components/MemeCard.svelte"
  import PostCard from "#lib/components/PostCard.svelte"
  import Spotlight from "#lib/components/Spotlight.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { FEED_MAX_PAGES, FEED_TABS, type FeedTab } from "#lib/domain/feed.ts"
  import { groupFeed } from "#lib/domain/feed-groups.ts"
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
  // Changing tab keeps focus on the tab (and the page title stays): say what changed.
  let tabStatus = $state("")
  async function showTab(tab: FeedTab) {
    await goto(tabHref(tab), { reset: false })
    tabStatus = m.feed_showing({ tab: tabLabels[tab]().toLocaleLowerCase(getLocale()) })
  }
  const tabQuery = $derived(data.feed?.tab && data.feed.tab !== "all" ? `tab=${data.feed.tab}&` : "")
  // Without JavaScript, "show older" is a link to the next page. With it, the
  // newest page grows (?pages=N, kept in the URL so a refresh, Back or a
  // reaction's reload keeps what was loaded), up to a cap.
  let loadedStatus = $state("")
  let reachedEnd = $state(false)
  let end = $state<HTMLElement>()

  async function loadOlder(href: string) {
    const pages = data.feed?.pages ?? 1
    if (data.feed?.older || pages >= FEED_MAX_PAGES) {
      await goto(href)
      return
    }
    const url = new URL(page.url.href)
    url.searchParams.set("pages", String(pages + 1))
    await goto(url, { replace: true, reset: false })
    loadedStatus = m.more_loaded()
    if (!data.feed?.next) {
      // The button is gone: move focus to where the feed ends, and say so.
      reachedEnd = true
      await tick()
      end?.focus()
    }
  }

  // Matches the side column's breakpoint in app.css: only poll while it shows.
  const wide = new MediaQuery("width >= 76rem", false)

  // The button goes away once pressed: focus the newest post, and say so.
  let refreshing = $state(false)
  async function showNew() {
    refreshing = true
    await invalidateAll().finally(() => (refreshing = false))
    tabStatus = m.feed_updated()
    await tick()
    const first = document.querySelector<HTMLElement>(".fh-feed > :is(article, div, section)")
    if (first) {
      first.setAttribute("tabindex", "-1")
      first.focus()
    }
  }

  // Repeats fold into one row: level-ups to one level and members joining
  // (close in time), and greetings in a row on one wall.
  const entries = $derived(
    groupFeed(
      data.feed?.items ?? [],
      (item) =>
        item.kind === "level_up"
          ? `level_up:${item.level}`
          : item.kind === "joined" && !item.birthdayPerson
            ? "joined"
            : item.kind === "wall_post"
              ? `wall_post:${item.target.id}`
              : null,
      (key) => key.startsWith("wall_post:"),
    ),
  )

  const levelUps = $derived(
    (data.feed?.items ?? []).flatMap((item) =>
      item.kind === "level_up" ? [{ actor: item.actor, level: item.level, createdAt: item.createdAt }] : [],
    ),
  )

  // Something newer than what this page loaded with (from the pulse).
  const fresh = $derived(!data.feed?.older && hasNewActivity(pulse.head, data.pulse?.head ?? null))
</script>

<svelte:head>
  <title>{m.site_name()}</title>
</svelte:head>

{#if data.user && data.feed}
<div class="fh-home">
  <main class="fh-main ui-layout-column">
    <!-- No visible title: the feed speaks for itself. Screen readers still get a heading. -->
    <h1 class="ui-sr-only">{m.hello({ name: data.user.displayName })}</h1>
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
      <Composer name={firstName} me={data.user} {form} />
      {#if data.krypin}
        <KrypinCard state={data.krypin.state} me={data.user.username} friends={data.krypin.friends} inviter={data.krypin.inviter} />
      {/if}
      <LevelParty {levelUps} me={data.user.username} />
      <Spotlight people={data.spotlight} />
    {/if}

    <!-- OPUI Tabs are radios; changing one loads that tab (a plain GET form without
         JavaScript). overflow="wrap": the default scroll layout assumes a panel per
         tab and clips the labels without one (logged in felix-bohlin/ui#443). -->
    <form method="get" action="/" class="fh-feed-tabs">
      <!-- role: OPUI's Tabs is a plain div, where aria-label alone is ignored. -->
      <Tabs name="tab" variant="line" overflow="wrap" value={data.feed.tab} role="radiogroup" aria-label={m.feed_filter()}>
        {#each FEED_TABS as tab (tab)}
          <TabsItem value={tab} onchange={() => showTab(tab)}>
            <TabsLabel>{tabLabels[tab]()}</TabsLabel>
          </TabsItem>
        {/each}
      </Tabs>
      <noscript><Button type="submit" size="small" variant="outlined">{m.feed_show()}</Button></noscript>
    </form>

    {#if fresh}
      <Button class="fh-new" size="small" variant="filled" color="primary" aria-busy={refreshing || undefined} onclick={showNew}>
        {m.feed_new()} · {m.feed_show_new()}
      </Button>
    {/if}

    <p class="ui-sr-only" role="status">{tabStatus}</p>
    <section class="ui-layout-column fh-feed" aria-labelledby="fh-feed-title">
      <h2 id="fh-feed-title" class="ui-sr-only">{m.feed_label()}</h2>
      {#if data.feed.older}
        <Button href="/?{data.feed.newer ? `${tabQuery}before=${data.feed.newer}` : tabQuery.slice(0, -1)}" variant="outlined" size="small">
          ← {m.feed_newer()}
        </Button>
      {/if}
      {#each entries as entry (entry.kind === "group" ? `g${entry.items[0].id}` : entry.item.id)}
        {#if entry.kind === "group"}
          <FeedEventGroup items={entry.items as never} now={data.now} />
        {:else}
        {@const item = entry.item}
        {#if item.kind === "post"}
          <PostCard post={item.post} now={data.now} />
        {:else if item.kind === "bf_ended"}
          <MemeCard id={item.id} actor={item.actor} ex={item.target} next={item.next} regained={item.regained} at={item.createdAt} now={data.now} />
        {:else if item.kind === "bf_regained"}
          <MemeCard id={item.id} actor={item.actor} ex={null} next={item.target} regained at={item.createdAt} now={data.now} />
        {:else}
          <FeedEvent {item} now={data.now} />
        {/if}
        {/if}
      {:else}
        {#if data.feed.tab === "posts"}
          <EmptyState label={m.feed_empty_posts()} description={m.feed_empty_posts_hint()}>
            {#snippet icon()}📝{/snippet}
          </EmptyState>
        {:else if data.feed.tab === "events"}
          <EmptyState label={m.feed_empty_events()} description={m.feed_empty_events_hint()}>
            {#snippet icon()}✨{/snippet}
          </EmptyState>
        {:else}
          <EmptyState label={m.feed_empty()} description={m.feed_empty_hint()}>
            {#snippet icon()}🎈{/snippet}
            {#snippet actions()}<Button href="/invites" variant="outlined">{m.nav_invites()}</Button>{/snippet}
          </EmptyState>
        {/if}
      {/each}
    </section>

    {#if data.feed.next}
      <LoadMore
        href="/?{tabQuery}before={data.feed.next}"
        label={m.feed_more()}
        loadingLabel={m.loading()}
        status={loadedStatus}
        onloadmore={loadOlder}
      />
    {:else if reachedEnd}
      <p class="fh-muted fh-feed-end" tabindex="-1" bind:this={end}>{m.feed_end()}</p>
    {/if}
  </main>

  <!-- Wide screens: the shoutbox beside the feed (narrow ones use the floating button). -->
  <aside class="fh-home-shouts" aria-labelledby="fh-home-shouts-title">
    <h2 id="fh-home-shouts-title">📣 {m.shoutbox_title()}</h2>
    {#if wide.current}
      {#await import("#lib/components/Shoutbox.svelte")}
        <SkeletonRows count={4} />
      {:then { default: Shoutbox }}
        <Shoutbox me={data.user} live={false} />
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
        <p class="fh-muted">{m.landing_invite_hint()}</p>
      </CardContent>
      <CardActions>
        <Button href="/login" variant="filled" color="primary">{m.log_in()}</Button>
      </CardActions>
      <!-- The language is a small toggle under the card's one button. -->
      <form method="post" action="/language" class="ui-layout-row fh-landing-language">
        <input type="hidden" name="back" value={page.url.pathname + page.url.search} />
        {#each locales as locale (locale)}
          <Button
            type="submit"
            name="locale"
            value={locale}
            variant="transparent"
            size="x-small"
            aria-pressed={getLocale() === locale}
          >
            {locale === "sv" ? m.language_sv() : m.language_en()}
          </Button>
        {/each}
      </form>
    </Card>
</main>
{/if}
