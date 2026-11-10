<!--
  The logged-in frame, after OPUI's App shell block: a header with the brand
  and an account menu, a sidebar on wide screens and a Drawer on narrow ones.
-->
<script lang="ts">
  import type { Snippet } from "svelte"
  import {
    Avatar,
    Button,
    Drawer,
    DrawerContent,
    DrawerHeader,
    DrawerTitle,
    List,
    ListItem,
    Menu,
  } from "opui-css/svelte"
  import { page } from "$app/state"
  import Icon from "#lib/components/Icon.svelte"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { possessive } from "#lib/domain/names.ts"
  import { isCurrent, NAV } from "#lib/nav.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let {
    user,
    seeding,
    children,
  }: {
    user: {
      displayName: string
      username: string
      role: "member" | "admin"
      avatarKey: string | null
    }
    seeding: {
      bp: { username: string; displayName: string }
      wallPosts: number
      members: number
    } | null
    children: Snippet
  } = $props()

  const items = $derived(NAV.filter((item) => !item.adminOnly || user.role === "admin"))
  const initials = $derived(
    user.displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join(""),
  )
  const here = $derived(page.url.pathname + page.url.search)
</script>

{#snippet navList()}
  <List variant="transparent">
    {#each items as item (item.href)}
      <ListItem href={item.href} aria-current={isCurrent(item.href, page.url.pathname) ? "page" : undefined}>
        {#snippet start()}<Icon name={item.icon} />{/snippet}
        {item.label()}
      </ListItem>
    {/each}
  </List>
{/snippet}

<div class="fh-shell">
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
    <a class="fh-brand" href="/">{m.site_name()}</a>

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
      <Avatar
        as="button"
        size="small"
        command="toggle-popover"
        commandfor="fh-account-menu"
        aria-label={m.account_menu({ name: user.displayName })}
      >
        {initials}
      </Avatar>
    {/if}
    <Menu
      id="fh-account-menu"
      align="end"
      items={[
        { label: m.nav_profile(), href: `/u/${user.username}` },
        { label: m.nav_edit_profile(), href: "/settings/profile" },
        { label: m.nav_security(), href: "/settings/security" },
        { label: "Svenska", type: "submit", form: "fh-language", name: "locale", value: "sv", "aria-current": getLocale() === "sv" ? "true" : undefined, borderTop: true },
        { label: "English", type: "submit", form: "fh-language", name: "locale", value: "en", "aria-current": getLocale() === "en" ? "true" : undefined },
        { label: m.log_out(), type: "submit", form: "fh-logout", borderTop: true },
      ]}
    />
    <!-- The menu's submit buttons point at these forms; they work without JavaScript. -->
    <form id="fh-language" method="post" action="/language" hidden>
      <input type="hidden" name="back" value={here} />
    </form>
    <form id="fh-logout" method="post" action="/logout" hidden></form>
  </header>

  <div class="fh-shell-body">
    <nav class="fh-shell-sidebar" aria-label={m.nav_main()}>
      {@render navList()}
    </nav>
    <div class="fh-shell-main">
      {#if seeding}
        <aside class="fh-seeding" aria-label={m.birthday_crown()}>
          <p>🤫 {m.seeding_banner({ name: seeding.bp.displayName })}</p>
          <p class="fh-seeding-meter">
            <strong>{m.seeding_meter({ posts: seeding.wallPosts, members: seeding.members })}</strong>
            <a href="/u/{seeding.bp.username}">{m.seeding_to_wall({ owner: possessive(seeding.bp.displayName, getLocale()) })} →</a>
          </p>
        </aside>
      {/if}
      {@render children()}
    </div>
  </div>
</div>

<Drawer id="fh-nav-drawer" aria-label={m.nav_main()}>
  <DrawerHeader>
    <DrawerTitle>{m.site_name()}</DrawerTitle>
  </DrawerHeader>
  <DrawerContent>
    {@render navList()}
  </DrawerContent>
</Drawer>
