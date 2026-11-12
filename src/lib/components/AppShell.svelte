<!--
  The logged-in frame, after OPUI's App shell block: a header with the brand
  and an account menu, a sidebar on wide screens and a Drawer on narrow ones.
-->
<script lang="ts">
  import { type Snippet, untrack } from "svelte"
  import {
    Avatar,
    Badge,
    Button,
    Drawer,
    DrawerContent,
    DrawerHeader,
    DrawerTitle,
    List,
    ListItem,
    Menu,
  } from "opui-css/svelte"
  import { MediaQuery } from "svelte/reactivity"
  import { onNavigate } from "$app/navigation"
  import { page } from "$app/state"
  import { swallowClickThrough } from "#lib/client/click-through.ts"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import { shoutbox } from "#lib/client/shoutbox.svelte.ts"
  import Icon from "#lib/components/Icon.svelte"
  import Mascot from "#lib/components/Mascot.svelte"
  import MemberCounter from "#lib/components/MemberCounter.svelte"
  import Ticker from "#lib/components/Ticker.svelte"
  import MessagesMenu from "#lib/components/MessagesMenu.svelte"
  import NotificationsMenu from "#lib/components/NotificationsMenu.svelte"
  import ProfileHoverCard from "#lib/components/ProfileHoverCard.svelte"
  import ReactorsDrawer from "#lib/components/ReactorsDrawer.svelte"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { initials as nameInitials, possessive } from "#lib/domain/names.ts"
  import { nextScheme, type Scheme, SCHEME_COOKIE, schemeClass, schemeCookieOptions } from "#lib/domain/scheme.ts"
  import { DEFAULT_SITE_STYLE, HEADER_COLORS, type SiteStyle } from "#lib/domain/site-style.ts"
  import { isCurrent, NAV } from "#lib/nav.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let {
    user,
    pulseData,
    revealDay = null,
    scheme: pinned = null,
    members = 0,
    children,
  }: {
    user: {
      displayName: string
      username: string
      role: "member" | "admin"
      avatarKey: string | null
      siteStyle?: SiteStyle | null
    }
    pulseData: {
      unread: number
      pmUnread: number
      head: number | null
      shoutHead: number | null
      minMs: number
    } | null
    /** On launch day (Stockholm): the birthday person, for the site-wide banner. */
    revealDay?: { username: string; displayName: string; birthday: boolean } | null
    /** Light or dark from the toggle's cookie; null follows the device. */
    scheme?: Scheme | null
    /** Active members, for the counter (the ticker keeps it fresh). */
    members?: number
    children: Snippet
  } = $props()

  // A link chosen in the menu drawer, the shoutbox sheet or the account
  // menu navigates behind it: close them first, so the new page isn't inert
  // and SvelteKit can move focus and announce its title.
  onNavigate(() => {
    for (const id of ["fh-nav-drawer", "fh-shout-drawer"]) {
      const dialog = document.getElementById(id)
      if (dialog instanceof HTMLDialogElement && dialog.open) dialog.close()
    }
    for (const id of ["fh-account-menu", "fh-pm-menu"]) {
      const menu = document.getElementById(id)
      if (menu?.matches(":popover-open")) menu.hidePopover()
    }
  })

  // Start the poll loop once; fresh server values arrive with each navigation.
  // untrack: start() reads the store, and the effect must only follow pulseData
  // (otherwise every poll would re-run it and reset the badge to stale data).
  $effect(() => {
    const data = pulseData
    if (data) untrack(() => pulse.start(data))
  })
  $effect(() => () => pulse.stop())
  const unread = $derived(pulse.live ? pulse.unread : (pulseData?.unread ?? 0))
  const pmUnread = $derived(pulse.live ? pulse.pmUnread : (pulseData?.pmUnread ?? 0))
  const badgeFor = (item: (typeof items)[number]) =>
    item.unreadBadge === "notifications" ? unread : item.unreadBadge === "messages" ? pmUnread : 0

  const items = $derived(NAV.filter((item) => !item.adminOnly || user.role === "admin"))
  const initials = $derived(nameInitials(user.displayName))
  const here = $derived(page.url.pathname + page.url.search)

  // Light or dark: the toggle pins one in a cookie (the server puts the class
  // on <html> from then on). With JavaScript it flips here and now, without a
  // request; without, the form posts to /scheme.
  const deviceDark = new MediaQuery("(prefers-color-scheme: dark)")
  let chosen = $state<Scheme | null>(untrack(() => pinned))
  const showing = $derived<Scheme>(chosen ?? (deviceDark.current ? "dark" : "light"))
  function toggleScheme(event: SubmitEvent) {
    event.preventDefault()
    const next = nextScheme(showing)
    chosen = next
    const root = document.documentElement
    root.classList.remove(schemeClass("light"), schemeClass("dark"))
    root.classList.add(schemeClass(next))
    const secure = location.protocol === "https:" ? "; secure" : ""
    document.cookie = `${SCHEME_COOKIE}=${next}; path=${schemeCookieOptions.path}; max-age=${schemeCookieOptions.maxAge}; samesite=${schemeCookieOptions.sameSite}${secure}`
  }

  // The browser's own bars (Safari's, Android's status bar) in the header's color.
  const headerColors = $derived(HEADER_COLORS[user.siteStyle ?? DEFAULT_SITE_STYLE])

  // The member counter: the server's count, then whatever the ticker brings.
  let liveMembers = $state<number | null>(null)
  const memberTotal = $derived(liveMembers ?? members)

  // No ticker where the page needs the whole screen below the header (the
  // chat view, the shoutbox page) or is a show of its own.
  const tickerHidden = $derived(
    ["/shouts", "/reveal", "/admin/bp/card"].includes(page.url.pathname) || Boolean(page.route.id?.startsWith("/(chat)")),
  )

  // The shoutbox: a floating button opens it in a drawer (a link to /shouts
  // without JavaScript). On the home page's wide layout it's a side column.
  let shoutsOpen = $state(false)
  const newShouts = $derived(pulse.live && shoutbox.hasNew(pulse.shoutHead))
  function openShouts(event: MouseEvent) {
    const drawer = document.getElementById("fh-shout-drawer")
    if (!(drawer instanceof HTMLDialogElement)) return
    event.preventDefault()
    drawer.showModal()
    shoutsOpen = true
  }
</script>

<svelte:head>
  {#if chosen}
    <meta name="theme-color" content={headerColors[chosen]} />
  {:else}
    <meta name="theme-color" media="(prefers-color-scheme: light)" content={headerColors.light} />
    <meta name="theme-color" media="(prefers-color-scheme: dark)" content={headerColors.dark} />
  {/if}
</svelte:head>

{#snippet navList()}
  <List variant="transparent" class="fh-nav">
    {#each items as item (item.href)}
      <ListItem href={item.href} aria-current={isCurrent(item.href, page.url.pathname) ? "page" : undefined}>
        {#snippet start()}<Icon name={item.icon} />{/snippet}
        {item.label()}
        {#snippet end()}
          {#if badgeFor(item) > 0}
            <span class="fh-count"><span aria-hidden="true">{badgeFor(item)}</span><span class="ui-sr-only">{m.nav_unread({ count: badgeFor(item) })}</span></span>
          {/if}
        {/snippet}
      </ListItem>
    {/each}
  </List>
{/snippet}

<div class="fh-shell">
  <!-- Past the header and the menu, straight to the page. -->
  <a class="fh-skip" href="#fh-content">{m.skip_to_content()}</a>
  <header class="fh-shell-header ui-layout-row ui-small">
    <Button
      class="fh-shell-menu"
      size="small"
      variant="transparent"
      command="show-modal"
      commandfor="fh-nav-drawer"
      aria-label={m.nav_open()}
    >
      <Icon name="menu" />
    </Button>
    <a class="fh-brand" href="/"><Mascot class="fh-brand-mascot" />{m.site_name()}</a>
    <MemberCounter count={memberTotal} class="fh-header-counter" />

    <!-- The count is in the button's name (the badge's own label would sit outside it). -->
    <Badge class="fh-pm-button" color="critical" invisible={pmUnread === 0}>
      <Button
        type="button"
        size="small"
        variant="transparent"
        command="toggle-popover"
        commandfor="fh-pm-menu"
        aria-label={pmUnread ? `${m.nav_messages()}, ${m.nav_unread({ count: pmUnread })}` : m.nav_messages()}
      >
        <Icon name="chat" />
      </Button>
      {#snippet indicator()}{pmUnread}{/snippet}
    </Badge>
    <MessagesMenu id="fh-pm-menu" />

    <Badge class="fh-bell" color="critical" invisible={unread === 0}>
      <Button
        type="button"
        size="small"
        variant="transparent"
        command="toggle-popover"
        commandfor="fh-notif-menu"
        aria-label={unread ? `${m.nav_notifications()}, ${m.nav_unread({ count: unread })}` : m.nav_notifications()}
      >
        <Icon name="bell" />
      </Button>
      {#snippet indicator()}{unread}{/snippet}
    </Badge>
    <NotificationsMenu id="fh-notif-menu" />

    {#if user.avatarKey}
      <Avatar
        as="button"
        size="small"
        command="toggle-popover"
        commandfor="fh-account-menu"
        aria-label={m.account_menu({ name: user.displayName })}
        src={mediaUrl("avatar", user.avatarKey)}
        alt=""
      />
    {:else}
      <!-- The name is hidden text, not aria-label: an aria-label that doesn't
           contain the visible initials fails "label in name" (WCAG 2.5.3). -->
      <Avatar as="button" size="small" command="toggle-popover" commandfor="fh-account-menu">
        <span aria-hidden="true">{initials}</span>
        <span class="ui-sr-only">{m.account_menu({ name: user.displayName })}</span>
      </Avatar>
    {/if}
    <Menu
      id="fh-account-menu"
      align="end"
      items={[
        { label: m.nav_profile(), href: `/u/${user.username}` },
        { label: m.nav_edit_profile(), href: `/u/${user.username}?edit=1` },
        { label: m.nav_theme(), href: "/settings/theme" },
        { label: m.nav_security(), href: "/settings/security" },
        { label: m.nav_push(), href: "/settings/notifications" },
        { label: m.nav_account(), href: "/settings/account" },
        // A toggle: one name, and aria-pressed says whether it's on.
        { label: m.scheme_dark(), type: "submit", form: "fh-scheme", name: "scheme", value: nextScheme(showing), "aria-pressed": showing === "dark" ? "true" : "false", borderTop: true },
        { label: "Svenska", type: "submit", form: "fh-language", name: "locale", value: "sv", "aria-current": getLocale() === "sv" ? "true" : undefined },
        { label: "English", type: "submit", form: "fh-language", name: "locale", value: "en", "aria-current": getLocale() === "en" ? "true" : undefined },
        { label: m.log_out(), type: "submit", form: "fh-logout", borderTop: true },
      ]}
    />
    <!-- The menu's submit buttons point at these forms; they work without JavaScript. -->
    <form id="fh-scheme" method="post" action="/scheme" hidden onsubmit={toggleScheme}>
      <input type="hidden" name="back" value={here} />
    </form>
    <form id="fh-language" method="post" action="/language" hidden>
      <input type="hidden" name="back" value={here} />
    </form>
    <form id="fh-logout" method="post" action="/logout" hidden></form>
  </header>
  {#if !tickerHidden}<Ticker onmembers={(n) => (liveMembers = n)} />{/if}

  <div class="fh-shell-body">
    <nav class="fh-shell-sidebar" aria-label={m.nav_main()}>
      {@render navList()}
    </nav>
    <div class="fh-shell-main" id="fh-content" tabindex="-1">
      {#if revealDay}
        <aside class="fh-party-banner" aria-label={m.party_banner_label()}>
          <p>🎉 {revealDay.birthday ? m.party_banner({ name: revealDay.displayName }) : m.party_banner_belated({ name: revealDay.displayName })} <a href="/u/{revealDay.username}">{m.party_banner_wall({ owner: possessive(revealDay.displayName, getLocale()) })} →</a></p>
        </aside>
      {/if}
      {@render children()}
    </div>
  </div>
</div>

<!-- Not where it would be in the way: the shoutbox page, the splash, the card,
     and the chat view (it would sit on the send button). -->
{#if !["/shouts", "/reveal", "/admin/bp/card"].includes(page.url.pathname) && !page.route.id?.startsWith("/(chat)")}
  <Button
    class={["fh-shout-fab", page.url.pathname === "/" && "fh-shout-fab-home"]}
    href="/shouts"
    variant="filled"
    color="primary"
    onclick={openShouts}
  >
    <span class="fh-shout-fab-glyph" aria-hidden="true">📣</span>
    <!-- On a phone only the megaphone shows; the name stays for screen readers. -->
    <span class="fh-shout-fab-text">{m.shoutbox_title()}</span>
    {#if newShouts}<span class="fh-dot"></span><span class="ui-sr-only">({m.shoutbox_new()})</span>{/if}
  </Button>
{/if}

<!-- oncancel: a tap outside closes the drawer, and must not also click what's under it. -->
<Drawer
  id="fh-shout-drawer"
  side="block-end"
  class="fh-shout-drawer"
  oncancel={swallowClickThrough}
  onclose={() => (shoutsOpen = false)}
>
  <DrawerHeader closeLabel={m.close()}>
    <DrawerTitle>📣 {m.shoutbox_title()}</DrawerTitle>
  </DrawerHeader>
  <DrawerContent>
    <!-- Only while open: one shoutbox on the page at a time (shout ids stay unique). -->
    <!-- Loaded on first open, so it isn't part of every page's JavaScript. -->
    {#if shoutsOpen}
      {#await import("#lib/components/Shoutbox.svelte")}
        <p class="fh-muted">{m.loading()}</p>
      {:then { default: Shoutbox }}
        <Shoutbox me={user} />
      {/await}
    {/if}
  </DrawerContent>
</Drawer>

<!-- Who reacted: one drawer for every reaction bar on the page. -->
<ReactorsDrawer />

<!-- The little profile over any name or avatar link. -->
<ProfileHoverCard />

<Drawer id="fh-nav-drawer" aria-label={m.nav_main()} oncancel={swallowClickThrough}>
  <DrawerHeader closeLabel={m.close()}>
    <DrawerTitle>{m.site_name()}</DrawerTitle>
  </DrawerHeader>
  <DrawerContent>
    {@render navList()}
    <MemberCounter count={memberTotal} class="fh-drawer-counter" />
  </DrawerContent>
</Drawer>
