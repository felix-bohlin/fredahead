<!--
  The logged-in frame, after OPUI's App shell block: a header with the brand,
  Megafonen and your avatar; a sidebar on wide screens, and on phones and
  tablets a bottom tab bar in thumb reach. The avatar opens the account Menu
  on wide screens and the "Du" sheet (a bottom Drawer) on narrow ones.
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
    Switch,
    SwitchInput,
    ToggleButton,
    ToggleGroup,
  } from "opui-css/svelte"
  import { MediaQuery } from "svelte/reactivity"
  import { invalidateAll, onNavigate } from "$app/navigation"
  import { page } from "$app/state"
  import { swallowClickThrough } from "#lib/client/click-through.ts"
  import { pullToRefresh } from "#lib/client/pull-refresh.ts"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import { shoutbox } from "#lib/client/shoutbox.svelte.ts"
  import Icon from "#lib/components/Icon.svelte"
  import SkeletonRows from "#lib/components/SkeletonRows.svelte"
  import Mascot from "#lib/components/Mascot.svelte"
  import MemberCounter from "#lib/components/MemberCounter.svelte"
  import Ticker from "#lib/components/Ticker.svelte"
  import MessagesMenu from "#lib/components/MessagesMenu.svelte"
  import NotificationsMenu from "#lib/components/NotificationsMenu.svelte"
  import ProfileHoverCard from "#lib/components/ProfileHoverCard.svelte"
  import ReactorsDrawer from "#lib/components/ReactorsDrawer.svelte"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { initials as nameInitials, possessive, firstName } from "#lib/domain/names.ts"
  import { type Scheme, SCHEME_COOKIE, schemeClass, schemeCookieOptions } from "#lib/domain/scheme.ts"
  import { DEFAULT_SITE_STYLE, HEADER_COLORS, type SiteStyle } from "#lib/domain/site-style.ts"
  import { formatDay } from "#lib/format.ts"
  import { isCurrent, NAV, TABS } from "#lib/nav.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale, type Locale } from "#lib/paraglide/runtime.js"

  let {
    user,
    seeding = null,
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
    /** Until the birthday person claims their account: the 🤫 banner. */
    seeding?: {
      bp: { username: string; displayName: string }
      wallPosts: number
      members: number
      revealDate: string | null
    } | null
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
    for (const id of ["fh-du-sheet", "fh-shout-drawer"]) {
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

  // The installed app has no pull to refresh of its own: Fredde does it.
  const installed = new MediaQuery("(display-mode: standalone) and (pointer: coarse)", false)
  let pullIndicator = $state<HTMLElement>()
  $effect(() => {
    if (!installed.current || !pullIndicator) return
    return pullToRefresh(pullIndicator, () => Promise.all([invalidateAll(), pulse.refresh()]))
  })
  const unread = $derived(pulse.live ? pulse.unread : (pulseData?.unread ?? 0))
  const pmUnread = $derived(pulse.live ? pulse.pmUnread : (pulseData?.pmUnread ?? 0))
  const badgeFor = (item: { unreadBadge?: "notifications" | "messages" }) =>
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
  function applyScheme(next: Scheme) {
    chosen = next
    const root = document.documentElement
    root.classList.remove(schemeClass("light"), schemeClass("dark"))
    root.classList.add(schemeClass(next))
    const secure = location.protocol === "https:" ? "; secure" : ""
    document.cookie = `${SCHEME_COOKIE}=${next}; path=${schemeCookieOptions.path}; max-age=${schemeCookieOptions.maxAge}; samesite=${schemeCookieOptions.sameSite}${secure}`
  }

  // The browser's own bars (Safari's, Android's status bar) in the header's color.
  const headerColors = $derived(HEADER_COLORS[user.siteStyle ?? DEFAULT_SITE_STYLE])

  // The tab bar's ＋ goes to the home page's composer. Already there, it
  // focuses the field during the tap itself, so a phone's keyboard opens.
  function composeHere(event: MouseEvent) {
    if (page.url.pathname !== "/") return
    const field = document.querySelector<HTMLTextAreaElement>("#fh-compose textarea")
    if (!field) return
    event.preventDefault()
    field.focus()
    field.scrollIntoView({ block: "center", behavior: "smooth" })
  }

  // The member counter: the server's count, then whatever the ticker brings.
  let liveMembers = $state<number | null>(null)
  const memberTotal = $derived(liveMembers ?? members)

  // The dark mode switch (in the account menu and the "Du" sheet): on is
  // dark, off is light, right away (without JavaScript its form posts to /scheme).
  function switchScheme(event: Event) {
    applyScheme((event.currentTarget as HTMLInputElement).checked ? "dark" : "light")
  }
  // The sheet's language toggle saves as soon as it's picked.
  function switchLanguage(event: Event) {
    const choice = event.target as HTMLInputElement
    if (choice.name === "locale" && choice.value !== getLocale()) choice.form?.requestSubmit()
  }
  const language = getLocale() satisfies Locale

  // No ticker where the page needs the whole screen below the header (the
  // chat view, the shoutbox page) or is a show of its own. On phones it's
  // only on the home page, where it's news; elsewhere it's 33px of motion.
  const tickerHidden = $derived(
    ["/shouts", "/reveal", "/admin/bp/card"].includes(page.url.pathname) || Boolean(page.route.id?.startsWith("/(chat)")),
  )
  const home = $derived(page.url.pathname === "/")
  // The pages that are a show of their own get no tab bar either, and an open
  // conversation keeps the whole screen for the chat and its reply box.
  const tabbarHidden = $derived(
    ["/reveal", "/admin/bp/card"].includes(page.url.pathname) ||
      (Boolean(page.route.id?.startsWith("/(chat)")) && page.url.pathname !== "/messages"),
  )
  // Megafonen's button: everywhere but its own page and the shows (on the
  // home page's wide layout it's a side column instead, see app.css).
  const shoutButton = $derived(!["/shouts", "/reveal", "/admin/bp/card"].includes(page.url.pathname))

  // The shoutbox: the header's 📣 (and the ticker's label) opens it in a
  // drawer, a link to /shouts without JavaScript. On the home page's wide
  // layout it's a side column.
  let shoutsOpen = $state(false)
  const newShouts = $derived(pulse.live && shoutbox.hasNew(pulse.shoutHead))
  function openShouts(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return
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

{#snippet accountAvatar(narrow: boolean)}
  <!-- One for each width: the wide one opens the Menu, the narrow one the sheet. -->
  {#if user.avatarKey}
    <Avatar
      as="button"
      size="small"
      class={narrow ? "fh-narrow-only" : "fh-wide-only"}
      command={narrow ? "show-modal" : "toggle-popover"}
      commandfor={narrow ? "fh-du-sheet" : "fh-account-menu"}
      aria-label={m.account_menu({ name: user.displayName })}
      src={mediaUrl("avatar", user.avatarKey)}
      alt=""
    />
  {:else}
    <!-- The name is hidden text, not aria-label: an aria-label that doesn't
         contain the visible initials fails "label in name" (WCAG 2.5.3). -->
    <Avatar
      as="button"
      size="small"
      class={narrow ? "fh-narrow-only" : "fh-wide-only"}
      command={narrow ? "show-modal" : "toggle-popover"}
      commandfor={narrow ? "fh-du-sheet" : "fh-account-menu"}
    >
      <span aria-hidden="true">{initials}</span>
      <span class="ui-sr-only">{m.account_menu({ name: user.displayName })}</span>
    </Avatar>
  {/if}
{/snippet}

<!-- In an open conversation on a phone the chat has the whole screen (its
     own head has the way back), see app.css. -->
<div class={["fh-shell", tabbarHidden && page.route.id?.startsWith("/(chat)") && "fh-shell-thread"]}>
  <!-- Past the header and the menu, straight to the page. -->
  <a class="fh-skip" href="#fh-content">{m.skip_to_content()}</a>
  <header class="fh-shell-header ui-layout-row ui-small">
    <a class="fh-brand" href="/"><Mascot class="fh-brand-mascot" />{m.site_name()}</a>
    <MemberCounter count={memberTotal} class="fh-header-counter" />

    {#if shoutButton}
      <!-- Megafonen: a link to /shouts, or the drawer with JavaScript. The dot
           says there's news; the name says so too, for screen readers. -->
      <!-- label="": the dot's words are in the button's name (a Badge label sits
           outside the button, see felix-bohlin/ui#443). -->
      <Badge class={["fh-shout-button", home && "fh-shout-button-home"]} color="critical" dot label="" invisible={!newShouts}>
        <Button
          href="/shouts"
          size="small"
          variant="transparent"
          round
          onclick={openShouts}
          aria-label={newShouts ? `${m.shoutbox_title()} (${m.shoutbox_new()})` : m.shoutbox_title()}
        >
          <Icon name="megaphone" />
        </Button>
      </Badge>
    {/if}

    <!-- Wide screens: messages and notifications as popovers here. Narrow
         ones have them in the tab bar. -->
    <!-- The count is in the button's name (the badge's own label would sit outside it). -->
    <Badge class="fh-pm-button fh-wide-only" color="critical" invisible={pmUnread === 0}>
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

    <Badge class="fh-bell fh-wide-only" color="critical" invisible={unread === 0}>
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

    {@render accountAvatar(false)}
    {@render accountAvatar(true)}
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
      ]}
    >
      <!-- Dark mode as a switch row, like the "Du" sheet's: the menu stays
           open, so you see it flip. Without JavaScript, Spara posts it. -->
      <ListItem choice="switch" label={m.scheme_dark()} borderTop>
        {#snippet end()}
          <SwitchInput form="fh-scheme" name="scheme" value="dark" checked={showing === "dark"} onchange={switchScheme} />
        {/snippet}
      </ListItem>
      <!-- Plain items: a ListItem button is always type="button" (its type
           prop is the control's), and these submit. See docs/opui-log.md. -->
      <noscript>
        <li><button type="submit" form="fh-scheme"><div class="ui-text"><p>{m.du_save()}</p></div></button></li>
      </noscript>
      {#each ["sv", "en"] as const as locale (locale)}
        <li>
          <button type="submit" form="fh-language" name="locale" value={locale} aria-current={getLocale() === locale ? "true" : undefined}>
            <div class="ui-text"><p>{locale === "sv" ? "Svenska" : "English"}</p></div>
          </button>
        </li>
      {/each}
      <li class="ui-border-top">
        <button type="submit" form="fh-logout"><div class="ui-text"><p>{m.log_out()}</p></div></button>
      </li>
    </Menu>
    <!-- The menu's switch and submit buttons point at these forms; they work
         without JavaScript. The hidden "light" counts when the switch is off. -->
    <form id="fh-scheme" method="post" action="/scheme" hidden>
      <input type="hidden" name="scheme" value="light" />
      <input type="hidden" name="back" value={here} />
    </form>
    <form id="fh-language" method="post" action="/language" hidden>
      <input type="hidden" name="back" value={here} />
    </form>
    <form id="fh-logout" method="post" action="/logout" hidden></form>
  </header>
  {#if !tickerHidden}
    <div class={["fh-ticker-slot", !home && "fh-ticker-elsewhere"]}>
      <Ticker onmembers={(n) => (liveMembers = n)} onopen={openShouts} />
    </div>
  {/if}

  {#if installed.current}
    <!-- Pull to refresh (installed app only): Fredde follows the finger, then spins. -->
    <div class="fh-pull" bind:this={pullIndicator} aria-hidden="true"><Mascot size="2.5rem" /></div>
  {/if}
  <div class="fh-shell-body">
    <nav class="fh-shell-sidebar" aria-label={m.nav_main()}>
      {@render navList()}
    </nav>
    <div class="fh-shell-main" id="fh-content" tabindex="-1">
      {#if revealDay}
        <aside class="fh-party-banner" aria-label={m.party_banner_label()}>
          <p>🎉 {revealDay.birthday ? m.party_banner({ name: firstName(revealDay.displayName) }) : m.party_banner_belated({ name: firstName(revealDay.displayName) })} <a href="/u/{revealDay.username}">{m.party_banner_wall({ owner: possessive(firstName(revealDay.displayName), getLocale()) })} →</a></p>
        </aside>
      {/if}
      <!-- Not where the page fills the screen under the header (the chat
           view, Megafonen, the shows): the ticker's pages. -->
      {#if seeding && !tickerHidden}
        <aside class="fh-seeding" aria-label={m.birthday_crown()}>
          <p>
            🤫 {seeding.revealDate
              ? m.seeding_banner({ name: firstName(seeding.bp.displayName), date: formatDay(seeding.revealDate, getLocale()) })
              : m.seeding_banner_soon({ name: firstName(seeding.bp.displayName) })}
          </p>
          <p class="fh-seeding-meter">
            <strong>{m.seeding_meter({ posts: seeding.wallPosts, members: seeding.members })}</strong>
            <a href="/u/{seeding.bp.username}">{m.seeding_to_wall({ owner: possessive(firstName(seeding.bp.displayName), getLocale()) })} →</a>
          </p>
        </aside>
      {/if}
      {@render children()}
    </div>
  </div>
</div>

<!-- Phones and tablets: the main places in thumb reach. Wide screens have the sidebar. -->
{#if !tabbarHidden}
  <nav class="fh-tabbar" aria-label={m.nav_main()}>
    {#each TABS as tab (tab.href)}
      {@const count = badgeFor(tab)}
      <a
        href={tab.href}
        class={["fh-tab", tab.action && "fh-tab-action"]}
        aria-current={!tab.action && isCurrent(tab.href, page.url.pathname) ? "page" : undefined}
        onclick={tab.action ? composeHere : undefined}
      >
        {#if tab.unreadBadge}
          <Badge color="critical" invisible={count === 0} label={m.nav_unread({ count })} hideLabel>
            <span class="fh-tab-icon"><Icon name={tab.icon} /></span>
            {#snippet indicator()}{count}{/snippet}
          </Badge>
        {:else}
          <span class="fh-tab-icon"><Icon name={tab.icon} /></span>
        {/if}
        <span class={tab.action ? "ui-sr-only" : "fh-tab-label"}>{tab.label()}</span>
      </a>
    {/each}
  </nav>
{/if}

<!-- oncancel: a tap outside closes the drawer, and must not also click what's under it. -->
<Drawer
  id="fh-shout-drawer"
  side="block-end"
  class="fh-shout-drawer"
  oncancel={swallowClickThrough}
  onclose={() => (shoutsOpen = false)}
>
  <DrawerHeader closeButton closeLabel={m.close()}>
    <DrawerTitle>📣 {m.shoutbox_title()}</DrawerTitle>
  </DrawerHeader>
  <DrawerContent>
    <!-- Only while open: one shoutbox on the page at a time (shout ids stay unique). -->
    <!-- Loaded on first open, so it isn't part of every page's JavaScript. -->
    {#if shoutsOpen}
      {#await import("#lib/components/Shoutbox.svelte")}
        <SkeletonRows count={4} />
      {:then { default: Shoutbox }}
        <Shoutbox me={user} />
      {/await}
    {/if}
  </DrawerContent>
</Drawer>

<!-- "Du": your account on phones and tablets, from the avatar. Everything the
     wide account Menu has, plus what the sidebar has beyond the tab bar. -->
<Drawer id="fh-du-sheet" side="block-end" class="fh-du-sheet" oncancel={swallowClickThrough}>
  <DrawerHeader closeButton closeLabel={m.close()}>
    <DrawerTitle>{user.displayName}</DrawerTitle>
  </DrawerHeader>
  <DrawerContent>
    <List variant="transparent" dense class="fh-du-list">
      <ListItem href="/u/{user.username}" label={m.nav_profile()} description="@{user.username}">
        {#snippet start()}
          {#if user.avatarKey}
            <Avatar size="small" src={mediaUrl("avatar", user.avatarKey, "t")} alt="" />
          {:else}
            <Avatar size="small" aria-hidden="true">{initials}</Avatar>
          {/if}
        {/snippet}
      </ListItem>
      {#each [
        { emoji: "✏️", label: m.nav_edit_profile(), href: `/u/${user.username}?edit=1` },
        { emoji: "🎨", label: m.nav_theme(), href: "/settings/theme" },
        { emoji: "🏆", label: m.nav_leaderboard(), href: "/leaderboard" },
        { emoji: "💌", label: m.nav_invites(), href: "/invites" },
        ...(user.role === "admin" ? [{ emoji: "🛡️", label: m.nav_admin(), href: "/admin" }] : []),
        { emoji: "🔑", label: m.nav_security(), href: "/settings/security" },
        { emoji: "🔔", label: m.nav_push(), href: "/settings/notifications" },
        { emoji: "🗂️", label: m.nav_account(), href: "/settings/account" },
      ] as link (link.href)}
        <ListItem href={link.href} aria-current={isCurrent(link.href, page.url.pathname) ? "page" : undefined}>
          {#snippet start()}<span class="fh-du-emoji" aria-hidden="true">{link.emoji}</span>{/snippet}
          {link.label}
        </ListItem>
      {/each}
    </List>

    <div class="fh-du-settings">
      <!-- Without JavaScript: the hidden "light" counts when the switch is off. -->
      <form method="post" action="/scheme" class="fh-du-row">
        <Switch label={m.scheme_dark()} name="scheme" value="dark" checked={showing === "dark"} spread onchange={switchScheme} />
        <input type="hidden" name="scheme" value="light" />
        <input type="hidden" name="back" value={here} />
        <noscript><Button type="submit" size="small" variant="outlined">{m.du_save()}</Button></noscript>
      </form>
      <form method="post" action="/language" class="fh-du-row" onchange={switchLanguage}>
        <fieldset class="fh-du-fieldset">
          <legend>{m.du_language()}</legend>
          <ToggleGroup name="locale" size="small" value={language}>
            <ToggleButton value="sv" lang="sv">Svenska</ToggleButton>
            <ToggleButton value="en" lang="en">English</ToggleButton>
          </ToggleGroup>
        </fieldset>
        <input type="hidden" name="back" value={here} />
        <noscript><Button type="submit" size="small" variant="outlined">{m.du_save()}</Button></noscript>
      </form>
      <form method="post" action="/logout" class="fh-du-row">
        <MemberCounter count={memberTotal} />
        <Button type="submit" variant="outlined" size="small"><Icon name="logout" /> {m.log_out()}</Button>
      </form>
    </div>
  </DrawerContent>
</Drawer>

<!-- Who reacted: one drawer for every reaction bar on the page. -->
<ReactorsDrawer />

<!-- The little profile over any name or avatar link. -->
<ProfileHoverCard />
