<script lang="ts">
  import { Button, Card, CardActions, CardContent, CardHeader, Tabs, TabsItem, TabsLabel } from "opui-css/svelte"
  import { goto, invalidateAll } from "$app/navigation"
  import { page } from "$app/state"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import Composer from "#lib/components/Composer.svelte"
  import FeedEvent from "#lib/components/FeedEvent.svelte"
  import PostCard from "#lib/components/PostCard.svelte"
  import { FEED_TABS, type FeedTab } from "#lib/domain/feed.ts"
  import { hasNewActivity } from "#lib/domain/pulse.ts"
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
  // Something newer than what this page loaded with (from the pulse).
  const fresh = $derived(!data.feed?.older && hasNewActivity(pulse.head, data.pulse?.head ?? null))
</script>

<svelte:head>
  <title>{m.site_name()}</title>
</svelte:head>

{#if data.user && data.feed}
  <main class="fh-main ui-layout-column">
    <h1>{m.hello({ name: data.user.displayName })}</h1>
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
      {#each data.feed.items as item (item.id)}
        {#if item.kind === "post"}
          <PostCard post={item.post} now={data.now} />
        {:else}
          <FeedEvent {item} now={data.now} />
        {/if}
      {:else}
        <p class="fh-muted">{m.feed_empty()}</p>
      {/each}
    </section>

    {#if data.feed.next}
      <Button
        href="/?{data.feed.tab === 'all' ? '' : `tab=${data.feed.tab}&`}before={data.feed.next}"
        variant="outlined">{m.feed_more()}</Button
      >
    {/if}
  </main>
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
